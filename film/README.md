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
| Dhira-Scroll-Wide.mp4 | 1280 × 720 website copy |
| Dhira-Scroll-Portrait.mp4 | 720 × 1280 website copy |
| Dhira-Scroll-Wide-540.mp4 | 960 × 540 constrained-device copy |
| Dhira-Scroll-Portrait-540.mp4 | 540 × 960 constrained-device copy |

The background masters have a keyframe every 15 frames. The website copies use a keyframe every six frames and avoid B-frames to reduce decoding work while scrolling. Both have a front-loaded MP4 index for seeking. The website fills the viewport with the matching background cut and stops on the market map.

## Timing

| Seconds | Shot |
| --- | --- |
| 0–1.81 | Push through the foliage towards a fresh red chilli |
| 1.81–4.25 | Macro view of a dried chilli surrounded by seeds |
| 4.25–8.75 | Track the chilli into the carton as it fills, folds and seals |
| 8.75–11.3 | Match the carton lettering to the truck's container |
| 11.3–15.4 | Lift and load the container |
| 15.4–19 | Pull back from the moving vessel through the cloud layer |
| 19–24 | Pull back from India and draw eleven connections across six continents in the website cuts |

The opening uses the project's existing illustrative harvest image. The remaining scenes use animated Three.js geometry, procedural materials, atmosphere and a Canvas map with public-domain Natural Earth coastlines. The packaging and branded transport are concepts for review. The map shows destinations schematically. It does not document shipping lanes or equipment ownership. The five reference recordings informed the camera work. No frames, audio or website branding from those recordings are included.

## Updating only the website map

The four Dhira-Scroll files contain the global ending. The existing Dhira-Journey review cuts and Dhira-Background editing masters retain their original regional artwork. Running the optimizer on those older masters will restore the old ending. Rebuild the masters first or use the following steps to replace only the last five seconds of the scrolling films.

The frame at 19 seconds is a keyframe. The script checks that the 570 preceding samples are unchanged, decodes each replacement, validates all twenty streaming fragments and backs up the previous films under `.qa` before replacing them. Use the same FFmpeg and libx264 versions as the existing scrolling copies.

```powershell
$env:REDO = "1"
$env:START = "19"
$env:END = "24"
$env:PASS = "wide"
$env:W = "1536"
$env:H = "864"
node film/render.mjs
$env:PASS = "portrait"
$env:W = "720"
$env:H = "1280"
node film/render.mjs
node film/replace-ending.mjs
node build.mjs
node build.mjs --web
node tests/world.mjs
$env:START = "0"
```

## Rebuilding

Use Node.js, the parent project's installed dependencies, Google Chrome and FFmpeg with libx264. Run these PowerShell commands from the project root. The renderer creates temporary frames under film/work. FFmpeg can be on PATH or supplied through the FFMPEG environment variable. An optional local install is available with `python -m pip install --target film/work/libs imageio-ffmpeg`.

```powershell
$env:REDO = "1"
$env:PASS = "hd"
$env:W = "1920"
$env:H = "1080"
node film/render.mjs
$env:PASS = "site"
$env:W = "960"
$env:H = "960"
node film/render.mjs
$env:PASS = "wide"
$env:W = "1536"
$env:H = "864"
node film/render.mjs
$env:PASS = "portrait"
$env:W = "720"
$env:H = "1280"
node film/render.mjs
node film/encode.mjs
node film/optimize.mjs
node film/optimize.mjs --compact
node film/check.mjs
```

To rebuild only the website backgrounds, render the wide and portrait passes and run `node film/encode.mjs wide` and `node film/encode.mjs portrait`. Run `node film/optimize.mjs` and `node film/optimize.mjs --compact` to encode all four scrolling copies from the masters. Run `npm run build` to refresh the local copies and standalone preview.

For previews, set PASS to a new folder name and set TIMES to a comma-separated list of seconds. Clear TIMES before rendering the full film. Without REDO the renderer resumes from missing frames. The renderer adapts the site's packing, vessel, ocean and shipping modules in memory. It never writes into the website source or build.
