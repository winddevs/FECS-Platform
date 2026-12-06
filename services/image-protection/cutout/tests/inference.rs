//! Real ONNX contract test. Requires the exact production model:
//!
//! BIBAE_CUTOUT_MODEL=/path/u2net_human_seg.onnx \
//! BIBAE_CUTOUT_INPUT=/path/source.jpg cargo test --test inference
//!
//! Without both variables this only checks that the model is required.

use std::path::Path;

#[test]
#[ignore = "requires BIBAE_CUTOUT_MODEL and BIBAE_CUTOUT_INPUT"]
fn real_model_returns_a_non_empty_alpha_matte() {
    let (Ok(model), Ok(input)) = (
        std::env::var("BIBAE_CUTOUT_MODEL"),
        std::env::var("BIBAE_CUTOUT_INPUT"),
    ) else {
        return;
    };

    let bytes = std::fs::read(input).expect("read input");
    let cutout =
        biba_cutout::remove_background(Path::new(&model), &bytes, 40_000_000).expect("real cutout");

    assert!(cutout.width() > 0 && cutout.height() > 0);
    let alpha: Vec<u8> = cutout
        .as_raw()
        .chunks_exact(4)
        .map(|pixel| pixel[3])
        .collect();
    let transparent = alpha.iter().filter(|value| **value < 16).count();
    let opaque = alpha.iter().filter(|value| **value > 240).count();
    assert!(transparent > 0, "background must become transparent");
    assert!(opaque > 0, "subject must remain visible");
}
