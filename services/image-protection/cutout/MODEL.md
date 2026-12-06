# U2-Net human segmentation model

`biba-cutout` uses the same model artifact as the audited local fixture
workflow. The model is downloaded at image build time and verified before it is
accepted; it is never downloaded at runtime.

| Field          | Value                                                                                |
| -------------- | ------------------------------------------------------------------------------------ |
| Name           | `u2net_human_seg`                                                                    |
| Source         | `https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net_human_seg.onnx` |
| Upstream model | U2-Net human segmentation, Apache-2.0                                                |
| Size           | 175,997,641 bytes                                                                    |
| SHA-256        | `01eb6a29a5c4d8edb30b56adad9bb3a2a0535338e480724a213e0acfd2d1c73c`                   |
| Upstream MD5   | `c09ddc2e0104f800e3e1bb4652583d1f`                                                   |
| Input          | RGB, 320x320, NCHW float32                                                           |
| Output         | One 320x320 float32 mask; min/max normalized to 0..255                               |

The Dockerfile keeps the SHA-256 pin. Any model replacement must update this
record, the Dockerfile pin, the quality baseline and the cutout tests together.
This model produces a matte only: it does not generate or reconstruct garment
pixels.

Run the real-model test locally:

```bash
cd services/image-protection/cutout
BIBAE_CUTOUT_MODEL=/path/to/u2net_human_seg.onnx \
BIBAE_CUTOUT_INPUT=/path/to/licensed-source.jpg \
cargo test --test inference -- --ignored
```
