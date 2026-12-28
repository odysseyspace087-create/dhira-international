# Dhira International Pvt. Ltd.

## Preview

Open **index.html** alongside its assets for the lightest preview. It loads only the matching film. To share one offline file, run `npm ci` and `npm run build` to generate **Dhira-International.html**. It includes the entire site and both films.

For a local web server, run `npm start` with Node.js installed and open [the preview](http://127.0.0.1:4173). Set PORT to change the port. Stop the preview with Ctrl+C.

The compass tracks the opening buffer. The target varies from 1.2 to 6 seconds of contiguous film based on measured download progress. A fresh high-resolution desktop visit buffers six seconds of film for the opening scroll. A high-resolution touch visit waits for at least one fragment after the intro. Recent high-resolution returns reserve about 3.6 seconds for a mouse wheel or six seconds for touch inertia so a fast partial cache hit cannot hide a slow connection. Slower connections buffer more frames for the first swipe. The player warms up the decoder, returns to the opening frame and unlocks input as the compass fades. The browser buffers later scenes in the background. On a slow connection, **Continue without video** appears after three seconds. If startup fails or takes more than 15 seconds, the still image and interactive map remain available. Links to Spices, About and Contact defer the film until a visitor returns to the journey.

Scroll down to move forward through the 24-second film. Scroll up to rewind and stop scrolling to hold a frame. **Scroll to explore** advances to the next scene. **Play journey** plays from the current position and scrolls the page in sync. Use the wheel, a swipe, the keyboard or the pause button to take control again. The navigation links skip ahead. The final shot pulls back from India to a world map with eleven selectable destinations across six continents. Select a pin to fill in the destination or enter any city or country in the form.

On the production site, both film orientations use Media Source Extensions where supported. MP4Box packages the original frames at build time into 20 fragments of 1.2 seconds each. The 720p, 1080p and 2160p players preload the matching opening still and 1.2 seconds of video. Each requests the remaining frames in one progressive response. Fresh desktop visits give the warmed video up to 180 ms to paint before starting the large transfer. The public continuation omits cookies so the browser can use a separate connection. On touch screens, the request starts as soon as the intro is appended. The 540p stream uses one request for the whole film on constrained links. The player can decode each fragment as soon as it arrives. The selected video continues streaming after the loader fades. The player first tries to resume an interrupted download at the next missing byte range. The player validates the returned range before appending. A large jump or failed resume switches to individual fragments. Recovery fetches up to four missing fragments at a time, starting at the current playhead and covering nearby frames in both directions. Public fragment requests omit credentials so the browser can use a separate connection if the main transfer has stalled. Subsequent retries alternate with regular same-origin requests for protected previews. Where Cache Storage is available, the player saves completed video fragments separately so a partial visit can resume without downloading the same frames again. The cache keeps one version per quality and orientation and removes superseded fragments when that orientation loads. The browser can reuse a successful quality choice for ten minutes when its opening URL matches the deployed version. Jumps can load the destination directly. The split-stream continuation allows 2.6 seconds without progress before the first range retry. Compact streams and individual fragments allow 3.5 seconds of inactivity. The player retries with increasing delays, even while stationary, then fills gaps behind the playhead for reverse scrolling. Apple touch devices, local previews, incompatible browsers and unrecoverable streaming failures use native MP4 byte ranges. On iPhone and iPad, a muted inline start primes the decoder. If playback requires a gesture, the loader offers **Enable animation**. With Reduce Motion enabled, the site waits for an explicit tap.

The production service worker checks the network on each normal visit to the homepage. If the request fails or takes longer than 300 ms, the worker can use a homepage saved in the last ten minutes while the network check continues. Explicit reloads and query URLs bypass this fallback. The worker does not intercept media requests. After building for the web, run `node tests/return.mjs` to exercise a delayed HTML response and `node tests/compact.mjs` for a compact return with all video requests blocked.

## Video quality

Run `node build.mjs --web` and `node tests/http.mjs dist` to preview the adaptive production player. Scrolling normally uses a 720p video of about 5.6 MB. Constrained devices or connections use a 540p video of about 3.2 MB. With sufficient CPU and memory, the player can use 1080p from 1400 physical pixels on the long edge and a reported 24 Mbps, or 4K from 3000 pixels and 60 Mbps. A decoder error or stalled startup on either larger version triggers a 720p retry.

On a normal visit with Media Source Extensions, the player checks the saved fragments first. Before a large uncached transfer, it gives a 360p preview of less than 0.75 MB up to 2.2 seconds to finish downloading. Devices with two or fewer CPU threads or 2 GB of memory or less skip the second decoder, as do visitors using Data Saver. A decoded opening and a ready preview let scrolling start without waiting for the usual buffer. If the connection stalls on 540p or 720p, the player can release the usable opening after 5.5 seconds. A fast scroll into a gap can briefly show the preview while the primary download continues. Once the main video catches up, it takes over again. The preview is released when the full timeline is buffered. If the main stream fails while a preview is available, the player can use that local copy for the rest of the visit. Run `node tests/preview.mjs` to verify the handoff with a stalled connection in both orientations.

After 320 ms at rest, eligible browsers with WebCodecs can sharpen the displayed frame to 1080p or 4K. A small index maps each frame to the byte range from its nearest keyframe. Only that range is requested, and moving again cancels the request. The motion video remains visible if a sharper frame is unavailable. Run `node tests/uhd.mjs` to check selection and playback, `node tests/detail.mjs` to check the matching frame and byte ranges, and `node tests/world.mjs` to verify the map pins.

The final camera stays centred on the destinations from Vancouver to Sydney. The 3D camera and map render at UHD resolution. The opening harvest photograph is 1536 � 1024, so that shot is limited by the original image.

## Timeline

The film fills the viewport behind the header, captions and scene controls until the product catalogue scrolls into view. At a screen aspect ratio of 5:4 or wider, the site uses the wide film with text on the left. Narrower screens use a portrait version with the subject above the text. The web page loads the matching video, while the offline file includes both. Both versions use the same timeline.

Each chapter in `index.html` has a `data-start` in seconds for its text and a `data-stop` for the scene links. Adjust these together if the film changes.

| Start in seconds | Scene | Link target in seconds |
|---|---|---|
| 0 | Harvest | 0 |
| 1.81 | Dried red chilli | 3.2 |
| 4.25 | Filling and sealing | 5.8 |
| 8.75 | Road transport | 10.25 |
| 11.3 | Crane loading | 13.85 |
| 15.4 | Ocean freight | 16.9 |
| 19 | Export markets | 23.45 |

## Before launch

- Confirm the six sample products, their forms, brand presentation and imagery with Dhira. The spice and harvest visuals are illustrative AI-generated assets. The custom 3D carton, crane, ship, containers and illustrative connections on the world map illustrate an export journey. Confirm the client's actual packing and transport arrangements before using the animation as a factual description of operations. No vessel ownership, ports or shipping lanes have been verified.
- Edit `js/content.js` to update products, map destinations or optional public contact links.

## Enquiry inbox

**Send Enquiry** posts to the same-origin `/api/business` function. The production site writes one private JSON record to the Vercel Blob store **dhira-enquiries** in Mumbai. Only production has access through the linked project's OIDC credentials and BLOB_STORE_ID. Keep the store private and connect it only to production. This site sends no email and has no public endpoint for reading enquiries.

To review an enquiry, sign in to Vercel, open the project's Storage tab, select **dhira-enquiries** and open `enquiries/<reference>.json`. Each file includes the reference, receipt time and buyer-supplied data. Treat these files as confidential. The reference shown to the buyer appears only after the server reads back the private record and compares it with the submitted data. The local admin dashboard has a separate database.

Offline HTML supports copying. A static host alone cannot accept submissions. The form keeps the buyer's inputs when it cannot confirm a write. Run `node tests/inbox.mjs` for the server-side validation and privacy tests using an in-memory store.

## Deploying to Vercel

Push to `main` to deploy the site. The root `vercel.json` overrides the previous Next.js preset and runs `node build.mjs --web`. Vercel publishes public assets from `dist/` and serves the enquiry handler from `api/business.mjs`. To reproduce this build locally, run `npm ci` followed by `node build.mjs --web`.

The build assigns content fingerprints to media, fonts, CSS and JS under `/static/`. Vercel can cache these URLs for a year while HTML revalidates. See the [Vercel cache guidance](https://vercel.com/docs/caching/cache-control-headers) and [compression documentation](https://vercel.com/docs/how-vercel-cdn-works/compression). After deployment, set TEST_URL to the canonical HTTPS origin and run `node tests/delivery.mjs` to check real CDN headers, Brotli, gzip and MP4 ranges.

## Development

Use Node.js 22 or 24. Run `npm ci` to install the pinned dependencies and `npm run build` to regenerate the local assets and standalone HTML. Keep all eight `Dhira-Scroll-*.mp4` videos and both `Dhira-Background-*.webp` posters in `film/output/`. A normal website build requires no 3D render or video encoder.

- `js/main.js` maps the sticky section's scroll distance to the 30 fps MP4. It keeps a single pending seek, drops obsolete requests and updates text when a frame is ready. Native video playback drives the scroll position during guided play.
- `js/media.js` picks a rendition once using available CPU, memory, display and network signals. The 540p option reduces decoded pixels by 44% on constrained connections or devices. The web build includes 540p, 720p, 1080p and 2160p in both orientations, each with all 720 frames. File previews and the standalone HTML use the lighter 720p copies. The standalone compass measures unpacking progress.
- CSS pins the stage and GSAP core eases the playhead. ResizeObserver updates cached geometry. During rapid movement, sustained slow seeking can temporarily favor nearby keyframes. The final position always uses the requested frame.
- `--scroll-speed` in `styles.css` is set to 0.70. Each scroll advances the film 70% as far as before. The full journey takes about 43% more scroll distance. Play journey still runs for 24 seconds. Reduced motion, data saver, very short viewports and video errors use a still image and a separate map.
- `js/enquiry.js` manages the catalogue, market selection and enquiry preview. `js/decor.js` and `js/geography.js` draw the fallback map. The public-domain Natural Earth coastline comes from world-atlas.
- The 3D film uses `film/` and the packing, shipping, vessel and ocean source modules in `js/`. See [film production notes](film/README.md) for rendering. Re-render the map if market locations change. The renderer and the buttons use the shared projection in `js/world.js`.
- The build bundles Manrope and EB Garamond with their licenses. The supplied logo is preserved in `assets/dhira-logo.jpeg`.

## Testing

With Chrome installed, run `node build.mjs --web` then `npm test`. Set TEST_CHANNEL to `msedge` to test Edge. Set TEST_URL to a served preview URL or standalone file URL to test another build. The smoke test intercepts the business API and keeps synthetic buyer details in the browser. Run `node tests/iphone.mjs`, `node tests/world.mjs` and `node tests/enquiry.mjs` to check playback, pin placement across all four resolutions and submission handling.

- Run `node tests/recovery.mjs` after the web build to test recovery from transient HTTP errors, a stalled response body and rotation during a retry. It starts its own local server.
- After `node build.mjs --web`, run `node tests/http.mjs dist` for a preview with local compression, range support and simulated CDN headers. Run `node tests/loader.mjs` with the server running to check progressive loading, rotation, skipping, constrained mobile, deep links, network failure and reduced motion.
- Run `node tests/perf.mjs dist .qa/perf.json` on an idle machine for fresh and repeat Chrome visits. The mobile profile uses a 390 × 844 display, 4× CPU slowdown, 4 Mbps and 80 ms latency. The scroll sample advances six seconds of film in three seconds. Frame gap and seek arrays give median, 95th percentile and maximum milliseconds. The Play click sample does not measure field INP.
- `node tests/touch.mjs` checks touch scrolling in both directions, interruption of guided playback and map taps in mobile emulation.
- `node tests/guided.mjs` verifies the full 24-second playback, synchronized scenes and automatic stop.
- `node tests/motion.mjs` measures frame timing during forward and reverse travel.
- `node tests/cold.mjs` measures first and repeat scrolling in a fresh browser. It defaults to the standalone file and also accepts TEST_URL.
- `node tests/views.mjs 1440x900 390x844` writes screenshots under tests/screens. Set FRAMES to a comma-separated list of scroll fractions to inspect custom positions.
