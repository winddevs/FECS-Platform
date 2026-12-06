//! U2-Net background removal used by the BiBae image-protection engine.
//!
//! Preprocessing and postprocessing intentionally mirror the audited
//! `u2net_human_seg` pipeline: RGB, Lanczos resize to 320x320, channel-wise
//! normalisation, min/max mask scaling, then an alpha matte at source size.

use std::io::Cursor;
use std::path::Path;

use image::codecs::png::PngEncoder;
use image::imageops::FilterType;
use image::{ColorType, DynamicImage, GrayImage, ImageEncoder, ImageReader, RgbaImage};
use ort::session::Session;
use ort::value::Tensor;
use thiserror::Error;

pub const MODEL_SIDE: u32 = 320;
const MEAN: [f32; 3] = [0.485, 0.456, 0.406];
const STD: [f32; 3] = [0.229, 0.224, 0.225];

#[derive(Debug, Error)]
pub enum CutoutError {
    #[error("could not decode input image")]
    Decode(#[source] image::ImageError),
    #[error("input image exceeds the configured pixel limit")]
    TooManyPixels,
    #[error("could not load the ONNX model")]
    Model(String),
    #[error("ONNX inference failed")]
    Inference(String),
    #[error("ONNX model returned an unexpected output shape")]
    InvalidOutput,
    #[error("could not process or encode the image")]
    Image(#[from] image::ImageError),
    #[error("could not write the output image")]
    Output(#[from] std::io::Error),
}

#[derive(Debug, Clone, PartialEq)]
pub struct ModelInput {
    pub shape: [usize; 4],
    pub data: Vec<f32>,
}

impl ModelInput {
    #[must_use]
    pub fn value_at(&self, channel: usize, y: usize, x: usize) -> f32 {
        let side = self.shape[2];
        self.data[channel * side * side + y * side + x]
    }
}

/// Decode, validate and convert an image to the model's NCHW input tensor.
pub fn preprocess_rgb(image: &DynamicImage, side: u32) -> Result<ModelInput, CutoutError> {
    if side == 0 {
        return Err(CutoutError::InvalidOutput);
    }
    let resized = image
        .resize_exact(side, side, FilterType::Lanczos3)
        .to_rgb8();
    let side = side as usize;
    let plane = side * side;
    let mut data = vec![0.0_f32; plane * 3];

    let max_value = resized
        .pixels()
        .flat_map(|pixel| pixel.0)
        .max()
        .unwrap_or(0)
        .max(1) as f32;

    for (index, pixel) in resized.pixels().enumerate() {
        let x = index % side;
        let y = index / side;
        for channel in 0..3 {
            let scaled = pixel.0[channel] as f32 / max_value;
            data[channel * plane + y * side + x] = (scaled - MEAN[channel]) / STD[channel];
        }
    }

    Ok(ModelInput {
        shape: [1, 3, side, side],
        data,
    })
}

/// Scale a raw single-channel model output to 0..=255.
#[must_use]
pub fn normalize_mask(values: &[f32]) -> Vec<u8> {
    let mut min = f32::INFINITY;
    let mut max = f32::NEG_INFINITY;
    for value in values {
        if value.is_finite() {
            min = min.min(*value);
            max = max.max(*value);
        }
    }
    if !min.is_finite() || !max.is_finite() || (max - min).abs() <= f32::EPSILON {
        return vec![0; values.len()];
    }
    values
        .iter()
        .map(|value| {
            let scaled = ((*value - min) / (max - min)).clamp(0.0, 1.0);
            (scaled * 255.0).round() as u8
        })
        .collect()
}

/// Turn the model's 320x320 output into a full-size 8-bit alpha matte.
pub fn mask_from_output(output: &[f32], width: u32, height: u32) -> Result<GrayImage, CutoutError> {
    let side = MODEL_SIDE as usize;
    if output.len() < side * side || width == 0 || height == 0 {
        return Err(CutoutError::InvalidOutput);
    }
    let normalized = normalize_mask(&output[..side * side]);
    let small = GrayImage::from_raw(MODEL_SIDE, MODEL_SIDE, normalized)
        .ok_or(CutoutError::InvalidOutput)?;
    Ok(image::imageops::resize(
        &small,
        width,
        height,
        FilterType::Lanczos3,
    ))
}

/// Keep source RGB pixels and replace their alpha with the matte.
pub fn apply_mask(image: &DynamicImage, mask: &GrayImage) -> Result<RgbaImage, CutoutError> {
    if image.width() != mask.width() || image.height() != mask.height() {
        return Err(CutoutError::InvalidOutput);
    }
    let mut output = image.to_rgba8();
    for (pixel, alpha) in output.pixels_mut().zip(mask.pixels()) {
        pixel.0[3] = alpha.0[0];
    }
    Ok(output)
}

pub fn encode_png(image: &RgbaImage) -> Result<Vec<u8>, CutoutError> {
    let mut bytes = Vec::new();
    let encoder = PngEncoder::new(&mut bytes);
    encoder.write_image(
        image.as_raw(),
        image.width(),
        image.height(),
        ColorType::Rgba8.into(),
    )?;
    Ok(bytes)
}

fn decode_bounded(data: &[u8], max_pixels: u64) -> Result<DynamicImage, CutoutError> {
    let reader = ImageReader::new(Cursor::new(data))
        .with_guessed_format()
        .map_err(|error| CutoutError::Decode(image::ImageError::IoError(error)))?;
    let (width, height) = reader.into_dimensions().map_err(CutoutError::Decode)?;
    if u64::from(width) * u64::from(height) > max_pixels {
        return Err(CutoutError::TooManyPixels);
    }
    ImageReader::new(Cursor::new(data))
        .with_guessed_format()
        .map_err(|error| CutoutError::Decode(image::ImageError::IoError(error)))?
        .decode()
        .map_err(CutoutError::Decode)
}

/// Run the complete private-image cutout pipeline.
pub fn remove_background(
    model_path: &Path,
    data: &[u8],
    max_pixels: u64,
) -> Result<RgbaImage, CutoutError> {
    let image = decode_bounded(data, max_pixels)?;
    let input = preprocess_rgb(&image, MODEL_SIDE)?;

    let environment = ort::init()
        .with_name("biba-cutout")
        .build()
        .map_err(|error| CutoutError::Model(error.to_string()))?;
    let builder =
        Session::builder(&environment).map_err(|error| CutoutError::Model(error.to_string()))?;
    let mut builder = builder
        .with_intra_threads(1)
        .map_err(|error| CutoutError::Model(error.to_string()))?;
    let mut session = builder
        .commit_from_file(model_path)
        .map_err(|error| CutoutError::Model(error.to_string()))?;
    let tensor = Tensor::from_array((input.shape, input.data))
        .map_err(|error| CutoutError::Inference(error.to_string()))?;
    let outputs = session
        .run(ort::inputs![tensor])
        .map_err(|error| CutoutError::Inference(error.to_string()))?;
    let (shape, values) = outputs[0]
        .try_extract_tensor::<f32>()
        .map_err(|error| CutoutError::Inference(error.to_string()))?;
    if shape.len() != 4
        || shape[0] != 1
        || shape[1] != 1
        || shape[2] != i64::from(MODEL_SIDE)
        || shape[3] != i64::from(MODEL_SIDE)
    {
        return Err(CutoutError::InvalidOutput);
    }
    let mask = mask_from_output(values, image.width(), image.height())?;
    apply_mask(&image, &mask)
}

/// Encode a cutout to PNG for the Python HTTP adapter.
pub fn remove_background_png(
    model_path: &Path,
    data: &[u8],
    max_pixels: u64,
) -> Result<(Vec<u8>, u32, u32), CutoutError> {
    let cutout = remove_background(model_path, data, max_pixels)?;
    let (width, height) = (cutout.width(), cutout.height());
    Ok((encode_png(&cutout)?, width, height))
}
