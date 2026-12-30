# Dhira International | The spice journey

Open [the website](../index.html) to see the two background cuts with the captions and controls. The repository contains the optimized scrolling videos and their opening posters. The full rendering process below also generates the masters and alternate cuts for [the review player](review.html). All MP4s are 24 seconds, silent, 30 fps, H.264 and 4:2:0.

| File in output | Intended use |
| --- | --- |
| Dhira-Journey-1080p.mp4 | 1920 × 1080 review master |
| Dhira-Journey-Web.mp4 | 1280 × 720 widescreen video |
| Dhira-Journey-Square.mp4 | 960 × 960 with independent camera framing for a square layout |
| Dhira-Journey-Web.webp and Dhira-Journey-Square.webp | Opening posters in the two aspect ratios |
| Dhira-Background-Wide.mp4 and .webp | 1536 × 864 film and poster for screens at least 5:4 |
| Dhira-Background-Portrait.mp4 and .webp | 720 × 1280 film and poster for narrower screens |
| Dhira-Scroll-Wide-2160.mp4 | 3840 � 2160 desktop Ultra HD |
| Dhira-Scroll-Portrait-2160.mp4 | 2160 � 3840 portrait Ultra HD |
| Dhira-Scroll-Wide-1080.mp4 | 1920 � 1080 desktop Full HD |
| Dhira-Scroll-Portrait-1080.mp4 | 1080 � 1920 portrait Full HD |
| Dhira-Scroll-Wide.mp4 | 1280 × 720 website copy |
| Dhira-Scroll-Portrait.mp4 | 720 × 1280 website copy |
| Dhira-Scroll-Wide-540.mp4 | 960 × 540 constrained-device copy |
| Dhira-Scroll-Portrait-540.mp4 | 540 × 960 constrained-device copy |

The background masters have a keyframe every 15 frames. The website copies use a keyframe every six frames and avoid B-frames to reduce decoding work while scrolling. Both have a front-loaded MP4 index for seeking. The website fills the viewport with the matching background cut and stops on the market map.

## Export Markets on the way back

Scrolling up from Our Spices holds the completed map until the top of the page, then fades to the opening shot. If you render new videos, refresh both map stills from the matching 2160p cuts before running the site build. The 23.45-second stop uses frame 703 at 30 fps.

Run these commands from the project root.

```sh
ffmpeg -y -ss 23.433333 -i film/output/Dhira-Scroll-Wide-2160.mp4 -frames:v 1 -vcodec libwebp -quality 92 -compression_level 5 film/output/Dhira-Markets-Wide.webp
ffmpeg -y -ss 23.433333 -i film/output/Dhira-Scroll-Portrait-2160.mp4 -frames:v 1 -vcodec libwebp -quality 92 -compression_level 5 film/output/Dhira-Markets-Portrait.webp
```

## Timing

| Seconds | Shot |
| --- | --- |
| 0–1.81 | Approach the red chilli on slate with cardamom, peppercorns, cumin and turmeric |
| 1.81–4.25 | Macro view of a dried chilli surrounded by seeds |
| 4.25–8.75 | Pack whole chillies alongside four separate spice pouches, then seal the carton |
| 8.75–11.3 | Match the carton lettering to the truck's container |
| 11.3–15.4 | Lift and load the container |
| 15.4–19 | Pull back from the moving vessel through the cloud layer |
| 19–24 | Pull back from India and draw eleven connections across six continents in the website cuts |

The opening uses a camera move across a shallow 3D relief textured with the generated still life in `assets/spices-on-slate.png`. The remaining scenes use animated Three.js geometry, procedural materials, atmosphere and a Canvas map with public-domain Natural Earth coastlines. The packaging and branded transport are concepts for review. The map shows destinations schematically. It does not document shipping lanes or equipment ownership. The five reference recordings informed the camera work. No frames, audio or website branding from those recordings are included.

## Rebuilding the website films

Install the project dependencies with `npm ci` and use Google Chrome with hardware acceleration. Install FFmpeg with libx264 on PATH or set FFMPEG to its executable. From the project root, run the following PowerShell commands. The separate cameras preserve caption space and the clickable map coordinates in `js/world.js`.

```powershell
$env:REDO = "1"
$env:START = "0"
$env:END = "24"
$env:FPS = "30"
$env:MSAA = "2"
$env:PASS = "wide-uhd"
$env:W = "3840"
$env:H = "2160"
node film/render.mjs
node film/encode-uhd.mjs wide
$env:PASS = "portrait-uhd"
$env:W = "2160"
$env:H = "3840"
node film/render.mjs
node film/encode-uhd.mjs portrait
node build.mjs
node build.mjs --web
node tests/uhd.mjs
node tests/world.mjs
```

Each 4K render produces 720 frames in `film/work`. Each track contains 20 streaming segments. The desktop 1080p scroll track has a keyframe every 12 frames and the other main tracks every six. The camera, shadows, chart and routes render at output resolution. The opening texture is 1254 by 1254 pixels.

To update only the opening, render with the dimensions and settings above, changing `END` to `2` and `PASS` to `wide-opening` then `portrait-opening`. Run `node film/replace-opening.mjs` instead of the full encoders, followed by both site builds. It checks that all compressed samples from frame 60 onward match the previous film in each 30 fps track. On 15 fps previews the cut is at frame 32. Backups are in `.qa`.

For the packing shot, render with `START` set to `3.2`, `END` to `8.8` and `PASS` to `wide-packing` then `portrait-packing`. Run `node film/replace-opening.mjs --packing` and rebuild the site. Each 30 fps track retains its original samples before frame 96 and from frame 264 onwards. The preview uses frames 48 to 135 at 15 fps. The pouches use spice textures from the site catalogue.

For a map-only change, use the same two camera settings with START set to 19. Skip both encoding commands and run `node film/replace-ending.mjs` after the second render. It validates all eight tracks, keeps the first 570 video samples unchanged, and backs up the previous films under `.qa`. Then rebuild both website versions and run the tests above. Reset START to 0 for the next full render.

## Separate review cuts

The original review player uses different framing. The following optional commands regenerate its cuts. The website uses the UHD workflow above.

```powershell
$env:START = "0"
$env:END = "24"
$env:REDO = "1"
$env:PASS = "hd"
$env:W = "1920"
$env:H = "1080"
node film/render.mjs
node film/encode.mjs hd
$env:PASS = "site"
$env:W = "960"
$env:H = "960"
node film/render.mjs
node film/encode.mjs site
node film/check.mjs
```

For previews, set PASS to a new folder name and set TIMES to a comma-separated list of seconds. Clear TIMES before rendering the full film. Without REDO the renderer resumes from missing frames. The renderer adapts the site's packing, vessel, ocean and shipping modules in memory. It never writes into the website source or build.
