# Design Studio — integrations, source projects and attribution

Design Studio remains an independent application. No connection to the user's other application or its MCP tools is enabled by this work.

## What was reused and what was studied

### Canvix

Canvix is the application foundation and remains under its MIT license. Keep its original `LICENSE` file and copyright notice in redistributions.

### Wishwa

Wishwa was studied for its layered visual-effects workflow, image masks, duotone/vignette controls, smart guides and brand-kit interactions. Design Studio now includes additional image looks inspired by that workflow (duotone with custom shadow/highlight colours, film grain, scanlines, emboss and metallic), alongside the existing image masks and filter pipeline. These effects run through the editor's shared pixel pipeline used by the canvas, video pre-render and SVG export approximation. Its MIT license is included in `third-party/WISHWA-LICENSE.txt`. This is an attribution/notice copy; it does not imply that Wishwa's complete editor runtime has been merged into the Konva editor.

### OpenDesign

OpenDesign was studied for template-field filling, brand-kit portability and agent-friendly REST workflows. Design Studio's existing smart-template engine handles `{{field}}` markers and CSV batch generation; Brand Kit JSON import/export is now supported in the Brand panel. Its MIT license is included in `third-party/OPENDESIGN-LICENSE.txt`. Design Studio already has a smart-template field engine and CSV bulk-fill endpoints; this project is a feature reference, not a vendored runtime.

### Doory

Doory was studied as a reference for motion, sound, presenter and collaboration workflows. Its Attribution Assurance License has additional launch-screen attribution conditions for binary redistribution. No Doory source code is copied into this application in this integration pass; do not copy code from it unless its signed license and prominent in-app attribution are deliberately adopted.

### ComfyUI

ComfyUI is an optional, separately installed image-generation engine. Design Studio communicates with its HTTP API when configured. ComfyUI's own GPL-3.0 license applies to ComfyUI itself; this project does not bundle or redistribute ComfyUI code or model weights.

## ComfyUI setup

1. Install and run ComfyUI on the same machine or a network host reachable by the Design Studio server.
2. Copy `.env.example` to `.env` if you have not already done so.
3. Set `COMFYUI_URL`, for example `http://127.0.0.1:8188`.
4. Set `COMFYUI_CHECKPOINT` to the exact checkpoint filename present in ComfyUI's `models/checkpoints` folder.
5. Restart Design Studio. Open Apps → AI Image Generator; it now uses the independent ComfyUI engine directly.

The default workflow is a basic checkpoint + CLIP text encode + KSampler + VAE decode + SaveImage graph. For custom models/workflows, set `COMFYUI_WORKFLOW_JSON` to a ComfyUI API-format workflow object. Supported string placeholders are `{{prompt}}`, `{{negative_prompt}}`, `{{width}}`, `{{height}}`, `{{seed}}` and `{{checkpoint}}`.

The server only contacts the URL configured in its environment; the browser cannot supply an arbitrary target URL. Generation can take up to 105 seconds. The same backend is shared by the image-generation panel, in-editor assistant action and MCP `generate_image` tool; it does not call the chat model image endpoint. This integration returns one PNG/JPEG/WebP image and does not yet support ComfyUI video workflows or node-graph editing inside Design Studio. Pixel filters are exact in the editor and video raster path; SVG export uses documented approximations for procedural texture filters such as grain and emboss.

## Feature reuse map

| Source project | Design Studio use |
|---|---|
| Canvix | Core editor, canvas, templates, AI routes, exports, projects and collaboration |
| Wishwa | Effects UX reference; MIT notice preserved |
| OpenDesign | Smart-template / field-fill and portable brand-kit design reference; MIT notice preserved |
| Doory | Animation, audio, presenter and collaboration feature reference only; no source copied |
| ComfyUI | Optional HTTP image-generation backend; separately installed |
