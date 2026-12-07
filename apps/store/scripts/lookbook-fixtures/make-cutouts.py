import numpy as np
from PIL import Image
from rembg import new_session, remove
session = new_session("u2net_human_seg")
for name in ("bb-01", "bb-02", "bb-03"):
    src = Image.open(f"/work/{name}.png").convert("RGB")
    out = remove(src, session=session, post_process_mask=True)
    out.save(f"/work/{name}-matte.png", optimize=True)
    a = np.asarray(out.getchannel("A"))
    ys, xs = np.where(a > 128)
    print(name, out.size, "bbox", xs.min(), ys.min(), xs.max(), ys.max(), "fg%", round(100 * (a > 128).mean(), 1))
