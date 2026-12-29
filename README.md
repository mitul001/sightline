# Sightline

[Open Sightline](https://mitul001.github.io/sightline/) in Safari or another modern browser. Open your camera, import a photo, or start with the sample. Choose Share → Add to Home Screen on iPhone for quick access.

**The bright box is the final photo.** Sightline starts with a square. Drag the image to fine-tune the crop, compare Wide, Balanced and Tight, or change the aspect ratio. Use **New shot** on a still photo, then tap a subject to choose your own.

## Camera scene lock

Hold still briefly when you open the camera. Sightline pins the first square to that view. Pan the phone and the square follows the original spot. The small **Original** thumbnail is your reference. Only **Reset** releases the lock during the camera session. After resetting, tap a detail or choose **Auto**, **AI frame** or **Scene AI**. Set your zoom, lens and aspect ratio before locking.

If a border goes outside the camera view, follow the amber prompt. If the view disappears entirely, the square hides. The shutter waits for the original frame to return. The app keeps checking against the same reference, even after a long absence. When motion access is available, the level button can enable extra direction hints. Without it, hints use the last visual match.

This is visual matching against one camera image. It works best when panning from the same place. Blur, blank surfaces, repeated patterns, changing light or a large change of viewpoint can interrupt or confuse matching. Turn the phone back to the original orientation if you rotated it. Closing or leaving the camera ends the session. The reference stays in memory on the device.

## Scene AI

Try **Sample photo → Palm beach → Scene AI** or import your own landscape. Choose **Region map** to see what the model recognized. Compare **Wide**, **Balanced** and **Tight**, then apply a frame. Choose **New shot** to clear it. For a live camera scan, keep the same view until the scan is complete. Scene AI runs once per request. The live camera tracks the view you chose.

- [DeepLab](https://tfhub.dev/tensorflow/tfjs-model/deeplab/ade20k/1/quantized/1/1) segments the image into regions such as sky, tree, sea and sand. Percentages estimate how much of the full view each region covers. Only the largest regions are listed.
- Sightline uses region sizes, the estimated sky boundary and sky colors to classify scenes and give composition tips. Small features can be missed and scene labels can be wrong.
- [NIMA MobileNet](https://github.com/idealo/image-quality-assessment/tree/dceaf7c2d218bc6e80b21d6e147e3b56a21b7f31), trained on AVA ratings, estimates a 1–10 aesthetic score for each preview at its original brightness. Scores are subjective. Sightline weighs these alongside framing, tree margins and possible clipping, so a slightly lower score can still win. Run Scene AI again after changing the composition rule or aspect ratio for fresh ratings.

Scene AI runs in a dedicated worker. Enable **Analyze fewer frames to save power** in Settings for a smaller analysis image. This leaves export resolution unchanged. If one model fails, results identify the missing feature. **Use quick framing** skips both models and gives three centered crops to compare by eye.

## AI frame

Tap **AI frame** to run a trained COCO-SSD detector on one image. Select a detected subject, compare the previews and apply the frame you like. The percentage is object detection confidence. The crop planner uses geometry, subject margins, edge detail and your composition rule. It can miss an object, especially in low light or a crowded scene.

## Camera and quality

- Photo tips examines brightness, contrast, edges and prominent lines. The level uses device orientation when permitted or shows an image-based estimate or reference.
- The shutter timer cycles between off, 3 and 10 seconds. Tap the shutter again to cancel a countdown.
- For the full image select Original in the aspect menu. Digital zoom crops pixels. Exposure adjusts brightness. Live JPEGs use the video stream resolution. For more detail import an original from your camera app. Exports are limited to 12 MP and 4096 pixels per side.
- If the shutter pauses, match the original thumbnail or tap Reset to start over.

## Privacy and offline use

Image analysis runs locally. The app has no photo upload endpoint. AI frame downloads TensorFlow.js, its WebAssembly backend and the COCO-SSD library from jsDelivr, and SSD Lite MobileNet V2 weights from Google Storage. Those hosts receive normal download requests. The first AI frame scan uses about 20 MB of data. Scene AI downloads its runtime from jsDelivr, DeepLab from TensorFlow Hub and NIMA weights from GitHub, about 19 MB in total on first use. These hosts receive download requests. Model weights are checked against pinned SHA-256 digests before Scene AI uses them. The browser caches app files and tries to cache model files. If the model is unavailable, local color and contrast analysis still works. Both practice photos are AI-generated.
