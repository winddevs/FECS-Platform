use biba_cutout::{MODEL_SIDE, mask_from_output, normalize_mask, preprocess_rgb};
use image::{DynamicImage, GrayImage, Luma, Rgb, RgbImage};

fn solid(width: u32, height: u32, pixel: [u8; 3]) -> DynamicImage {
    DynamicImage::ImageRgb8(RgbImage::from_pixel(width, height, Rgb(pixel)))
}

#[test]
fn preprocess_matches_u2net_normalization_and_layout() {
    let image = solid(8, 4, [255, 128, 0]);
    let tensor = preprocess_rgb(&image, 4).expect("preprocess");

    assert_eq!(tensor.shape, [1, 3, 4, 4]);
    let red = tensor.value_at(0, 0, 0);
    let green = tensor.value_at(1, 0, 0);
    let blue = tensor.value_at(2, 0, 0);
    assert!((red - (1.0 - 0.485) / 0.229).abs() < 1e-5);
    assert!((green - ((128.0 / 255.0) - 0.456) / 0.224).abs() < 1e-5);
    assert!((blue - (0.0 - 0.406) / 0.225).abs() < 1e-5);
}

#[test]
fn flat_masks_become_empty_instead_of_nan() {
    let mask = normalize_mask(&[0.25; MODEL_SIDE as usize * MODEL_SIDE as usize]);
    assert!(mask.iter().all(|value| *value == 0));
}

#[test]
fn model_output_is_scaled_to_the_original_size() {
    let mut output = vec![0.0; MODEL_SIDE as usize * MODEL_SIDE as usize];
    let side = MODEL_SIDE as usize;
    for y in side / 4..(side * 3 / 4) {
        for x in side / 4..(side * 3 / 4) {
            output[y * side + x] = 1.0;
        }
    }
    let mask = mask_from_output(&output, 20, 10).expect("mask");

    assert_eq!((mask.width(), mask.height()), (20, 10));
    assert_eq!(mask.get_pixel(0, 0)[0], 0);
    assert!(mask.get_pixel(10, 5)[0] > 250);
}

#[test]
fn foreground_pixels_keep_their_colour_and_get_an_alpha_channel() {
    let image = solid(2, 1, [90, 120, 150]);
    let mut mask = GrayImage::new(2, 1);
    mask.put_pixel(0, 0, Luma([255]));
    mask.put_pixel(1, 0, Luma([0]));

    let cutout = biba_cutout::apply_mask(&image, &mask).expect("apply mask");

    assert_eq!(cutout.get_pixel(0, 0).0, [90, 120, 150, 255]);
    assert_eq!(cutout.get_pixel(1, 0).0, [90, 120, 150, 0]);
}

#[test]
fn encoded_cutout_is_rgba_png_not_a_flattened_jpeg() {
    let image = solid(2, 2, [90, 120, 150]);
    let mask = GrayImage::from_pixel(2, 2, Luma([128]));
    let cutout = biba_cutout::apply_mask(&image, &mask).expect("apply mask");
    let encoded = biba_cutout::encode_png(&cutout).expect("encode");

    let decoded = image::load_from_memory(&encoded).expect("decode");
    assert_eq!(decoded.color(), image::ColorType::Rgba8);
    assert_eq!(decoded.to_rgba8().get_pixel(0, 0).0, [90, 120, 150, 128]);
}
