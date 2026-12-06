use std::ffi::OsString;
use std::path::PathBuf;
use std::process::ExitCode;

use biba_cutout::{CutoutError, remove_background_png};

struct Args {
    model: PathBuf,
    input: PathBuf,
    output: PathBuf,
    max_pixels: u64,
}

fn usage() -> &'static str {
    "usage: biba-cutout --model <model.onnx> --input <image> --output <cutout.png> [--max-pixels <n>]"
}

fn parse_args() -> Result<Args, String> {
    let mut model = None;
    let mut input = None;
    let mut output = None;
    let mut max_pixels = 40_000_000_u64;
    let mut args = std::env::args_os().skip(1);
    while let Some(flag) = args.next() {
        let mut next_value = |name: &str| {
            args.next()
                .ok_or_else(|| format!("missing value for {name}"))
        };
        match flag.to_str() {
            Some("--model") => model = Some(PathBuf::from(next_value("--model")?)),
            Some("--input") => input = Some(PathBuf::from(next_value("--input")?)),
            Some("--output") => output = Some(PathBuf::from(next_value("--output")?)),
            Some("--max-pixels") => {
                let raw: OsString = next_value("--max-pixels")?;
                max_pixels = raw
                    .to_str()
                    .and_then(|text| text.parse::<u64>().ok())
                    .filter(|pixels| *pixels >= 1_000_000)
                    .ok_or_else(|| "invalid --max-pixels".to_string())?;
            }
            Some("-h" | "--help") => return Err(String::new()),
            _ => return Err(format!("unknown argument: {}", flag.to_string_lossy())),
        }
    }
    Ok(Args {
        model: model.ok_or_else(|| "missing --model".to_string())?,
        input: input.ok_or_else(|| "missing --input".to_string())?,
        output: output.ok_or_else(|| "missing --output".to_string())?,
        max_pixels,
    })
}

fn run() -> Result<(), CutoutError> {
    let args = parse_args().map_err(|message| {
        if !message.is_empty() {
            eprintln!("{message}\n{}", usage());
        } else {
            println!("{}", usage());
        }
        CutoutError::InvalidOutput
    })?;
    let data = std::fs::read(args.input)?;
    let (png, width, height) = remove_background_png(&args.model, &data, args.max_pixels)?;
    std::fs::write(args.output, png)?;
    println!("{{\"width\":{width},\"height\":{height}}}");
    Ok(())
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("biba-cutout: {error}");
            let code = match error {
                CutoutError::Decode(_) | CutoutError::TooManyPixels => 2,
                _ => 1,
            };
            ExitCode::from(code)
        }
    }
}
