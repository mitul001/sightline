# Sightline

A browser camera coach with live tracking, manual subject selection, composition guides, automatic cropping, brightness adjustment and JPEG export.

Open the [camera app](https://mitul001.github.io/sightline/) in Safari and allow camera access, or import a photo. Tap a subject, follow the dashed target and use the shutter. Use Share → Add to Home Screen for quick access.

The app uses local color and contrast analysis and patch tracking. It does not upload photos. Tracking can drift, so tap again if necessary. Digital crop and brightness adjustments apply to the image. Live captures use the browser's video stream resolution. The bundled practice image is AI-generated.

## Development

Serve the root with a static web server on localhost or HTTPS. Run `node test.cjs` for the geometry and tracking checks. GitHub Pages publishes the root of the `gh-pages` branch. To release changes, run the checks on `main` and fast-forward `gh-pages` to the tested commit. Bump the cache version in sw.js when updating cached assets.
