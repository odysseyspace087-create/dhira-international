# Dhira International Pvt. Ltd.

## Preview

Open **index.html** alongside its assets for the lightest preview. It loads only the matching film. To share one offline file, run `npm ci` and `npm run build` to generate **Dhira-International.html**. It includes the entire site and both films.

For a local web server, run `npm start` with Node.js installed and open [the preview](http://127.0.0.1:4173). Set PORT to change the port. Stop the preview with Ctrl+C.

Scroll down to move forward through the 24-second film. Scroll up to rewind and stop scrolling to hold a frame. **Scroll to explore** advances to the next scene. **Play journey** plays from the current position and scrolls the page in sync. Use the wheel, a swipe, the keyboard or the pause button to take control again. The navigation links skip ahead. Select a map pin to fill in the destination or enter it directly on the enquiry form.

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

- Confirm the six sample products, their forms, brand presentation and imagery with Dhira. The spice and harvest visuals are illustrative AI-generated assets. The custom 3D carton, crane, ship, containers and routes to Dubai and Bangladesh illustrate an export journey. Confirm the client's actual packing and transport arrangements before using the animation as a factual description of operations. No vessel ownership, ports or shipping lanes have been verified.
- Edit `js/content.js` to update the catalogue, market labels, coordinates, phone, email and enquiry service. The actual enquiry form is local by default. The user can preview and copy a formatted enquiry. It never claims that a message has been delivered without a successful service response.
- For live enquiries, provide an HTTPS endpoint accepting a JSON POST with name, company, email, destination, product, quantity, unit and message. Return a 2xx response only after the enquiry is accepted. Validate fields on the server, add anti-spam measures and keep service secrets out of the frontend. Verify delivery and approve any required privacy notices before publishing.

## Deploying to Vercel

Push to `main` to deploy the site. The root `vercel.json` overrides the previous Next.js preset and runs `node build.mjs --web`. Only the public files in `dist/` are published. To reproduce this build locally, run `npm ci` followed by `node build.mjs --web`.

Check that both `assets/web/journey-wide.mp4` and `assets/web/journey-portrait.mp4` respond to byte-range requests with HTTP 206 and `Content-Type: video/mp4`. The enquiry form remains in preview mode until a delivery service is configured.

## Development

Use Node.js 22 or 24. Run `npm ci` to install the pinned dependencies and `npm run build` to regenerate the web assets and standalone HTML. Keep both `Dhira-Scroll-*.mp4` videos and `Dhira-Background-*.webp` posters in `film/output/`. A normal website build requires no 3D render or video encoder.

- `js/main.js` maps the sticky section's scroll distance to the 30 fps MP4. It keeps a single pending seek, drops obsolete requests and updates text when a frame is ready. Native video playback drives the scroll position during guided play.
- `--scroll-speed` in `styles.css` is set to 0.70. Each scroll advances the film 70% as far as before. The full journey takes about 43% more scroll distance. Play journey still runs for 24 seconds. Reduced motion, data saver, very short viewports and video errors use a still image and a separate map.
- `js/enquiry.js` manages the catalogue, market selection and enquiry preview. `js/decor.js` and `js/geography.js` draw the fallback map. The public-domain Natural Earth coastline comes from world-atlas.
- The 3D film uses `film/` and the packing, shipping, vessel and ocean source modules in `js/`. See [film production notes](film/README.md) for rendering. Re-render the map if market locations change. Update the clickable regions in `styles.css` to match the final frame.
- The build bundles Manrope and EB Garamond with their licenses. The supplied logo is preserved in `assets/dhira-logo.jpeg`.

## Testing

With Chrome installed, run `npm test`. Set TEST_CHANNEL to `msedge` to test Edge. Set TEST_URL to a served preview URL or standalone file URL to test another build. Keep the enquiry form in preview mode for tests using synthetic buyer details.

- `node tests/touch.mjs` checks touch scrolling in both directions, interruption of guided playback and map taps in mobile emulation.
- `node tests/guided.mjs` verifies the full 24-second playback, synchronized scenes and automatic stop.
- `node tests/motion.mjs` measures frame timing during forward and reverse travel.
- `node tests/cold.mjs` measures first and repeat scrolling in a fresh browser. It defaults to the standalone file and also accepts TEST_URL.
- `node tests/views.mjs 1440x900 390x844` writes screenshots under tests/screens. Set FRAMES to a comma-separated list of scroll fractions to inspect custom positions.
