# Sightline

[Open Sightline](https://mitul001.github.io/sightline/) in Safari or another modern browser. Open your camera, import a photo, or start with the sample. Choose Share → Add to Home Screen on iPhone for quick access.

**The bright box is the final photo.** Sightline starts with a square. Drag the image to fine-tune the crop, compare Wide, Balanced and Tight, or change the aspect ratio. The camera guide stays fixed until you intentionally select another frame. Use New shot, then tap a subject to choose your own.

## AI frame

Tap **AI frame** to run a trained COCO-SSD detector on one image. Select a detected subject, compare the previews and apply the frame you like. The percentage is object detection confidence. The crop planner uses geometry, subject margins, edge detail and your composition rule. It can miss an object, especially in low light or a crowded scene.

## Camera and quality

- Photo tips examines brightness, contrast, edges and prominent lines. The level uses device orientation when permitted or shows an image-based estimate or reference.
- The shutter timer cycles between off, 3 and 10 seconds. Tap the shutter again to cancel a countdown.
- For the full image select Original in the aspect menu. Digital zoom crops pixels. Exposure adjusts brightness. Live JPEGs use the video stream resolution. For more detail import an original from your camera app. Exports are limited to 12 MP and 4096 pixels per side.
- When tracking fails, follow the locked frame by eye or start a new shot.

## Privacy and offline use

Image analysis runs locally. The app has no photo upload endpoint. AI frame downloads TensorFlow.js, its WebAssembly backend and the COCO-SSD library from jsDelivr, and SSD Lite MobileNet V2 weights from Google Storage. Those hosts receive normal download requests. The first scan uses about 20 MB of data. The browser caches app files and tries to cache model files. If the model is unavailable, local color and contrast analysis still works. The bundled practice photo is AI-generated.
