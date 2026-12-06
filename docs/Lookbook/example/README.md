# BiBae Runway Lookbook

Open `index.html` in a browser. No build tools or dependencies are needed. For local hosting: `python3 -m http.server 8080` in this directory, then open `http://localhost:8080`.

## Controls

- Drag right, scroll down, or press the next button to advance; reverse to go back.
- Focus the runway and use arrow keys. Click an upcoming model to jump to it.
- Shop the look, wishlist, and cart are local demo interactions; no payments, authentication or backend.
- The product rail switches to a horizontal layout at 820px.

## Asset replacement

The HTML references the two original transparent sprite sheets listed in the public MotionSites recreation brief. They are not bundled; network availability and usage rights must be checked. If unavailable, original inline vector placeholders appear. To use local assets, set `source.models` and `source.products` to local paths. The crop rectangles are in normalized sheet coordinates (960 × 540 and 960 × 720). Replace these boxes if you change sheet layout. Use original high-resolution transparent WebP or PNG files for sharp foregrounds; do not upscale low-resolution cutouts. Use your own licensed images before production.

## Implementation notes

The standalone demo uses a floating look position, piecewise depth interpolation, GPU-friendly transforms, and a synchronized cyclic product rail. It respects reduced motion. The `looks` and `items` arrays are sample data, not the BiBae catalog. The cart and wishlist are in-memory, reset on reload; replace them with your actual ecommerce state. Header account/search are placeholders. No live Medusa/Payload API connection.

Reference: https://motionsites.ai/?prompt=vell-lookbook and https://uidiscovery.com/motionsites/vell-lookbook . This is an independent implementation of the interaction concept, with BiBae sample branding.
