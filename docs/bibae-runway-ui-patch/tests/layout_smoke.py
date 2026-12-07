"""Browser geometry smoke test of the shipped CSS using a synthetic rectangular cutout.
Not a React/FECS integration or photographic quality test. Requires playwright + chromium.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
ROOT = Path(__file__).resolve().parents[1]
css = (ROOT / 'components/runway.module.css').read_text()
# 400x1000 asset, transparent padding top 50px, shoes end at 920px.
svg = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="1000"><rect x="120" y="50" width="160" height="870" fill="#292420"/></svg>'
url = 'data:image/svg+xml;base64,' + base64.b64encode(svg.encode()).decode()
html = f'''<html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{{margin:0}}{css}</style><section class="root" data-theme="studio-light" data-mode="full"><div class="layout"><div class="stage"><div class="floor"></div><div class="models"><div class="model" style="--anchor-x:-50%;--anchor-y:-92%;--image-factor:{1/.87};--image-ratio:.4;--contact-ratio:.12;--initial-x:78%;--initial-y:90%;--initial-scale:.79"><div class="castShadow"></div><div class="contactShadow"></div><img src="{url}" class="portrait"></div></div><div class="editorial"><p class="eyebrow">IN BETWEEN · RUNWAY</p><h2>LOOK 02</h2><p class="lookName">Modern silhouette</p><p class="caption">Vẻ đẹp trong những điều vừa đủ.</p><button class="primary">Mua theo Look →</button></div><div class="controls"><button>←</button>02 / 06<button>→</button></div></div><aside class="rail"><div class="railHeading"><h3>SHOP THE LOOK</h3></div><div class="cards"><article class="card"><div class="thumb"><img src="{url}"></div><div class="cardBody"><h4>Sản phẩm BiBae</h4><p class="price">790.000 ₫</p><div class="variantRow"><div class="sizes"><button>S</button><button>M</button><button>L</button></div><button class="bag">+</button></div></div></article></div></aside></div></section></html>'''
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    for width,height in [(1440,900),(1024,768),(390,844),(320,568)]:
        page = browser.new_page(viewport={'width':width,'height':height})
        page.set_content(html)
        out = page.evaluate('''() => {let q=s=>document.querySelector(s).getBoundingClientRect();let img=q('.portrait'), model=q('.model'), shadow=q('.contactShadow'), stage=q('.stage');return {gap: Math.abs(img.top+img.height*.92-model.top), contact:Math.abs(shadow.top+shadow.height/2-model.top), overflow: document.documentElement.scrollWidth-innerWidth, imgHeight: img.height,stageHeight:stage.height};}''')
        assert out['imgHeight']>0 and out['stageHeight']>0, out
        assert out['gap']<1 and out['contact']<2 and out['overflow']<=1, (width,out)
        print(f'PASS {width}x{height}: shoe-anchor={out["gap"]:.3f}px shadow-center={out["contact"]:.3f}px no horizontal overflow')
        page.close()
    browser.close()
