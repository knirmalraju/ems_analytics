# SkySong EMS (Next.js)

## Run it
    npm install
    npm run dev            # http://127.0.0.1:3000 (if the port is busy: npm run dev -- -p 3217)
Production: `npm run build && npm start`

## Refresh the bundled data
    npm run data -- /path/to/folder/with/the/3/xlsx/files
Or upload the files on the Settings page (stays in your browser).

`public/ems.json` holds real bookings and is git-ignored, so a deployed copy starts empty and users upload their own files on the Settings page.
Locally, `npm run data` creates it and the app loads it automatically. Do not publish it; anything in `public/` is downloadable.

## Structure
    src/app/           one folder per page (overview, analytics, clients, rooms, discounts, bookings, reports, settings)
    src/components/    Shell (sidebar, top bar), Panels (slide-overs), ui (cards, buttons, tables)
    src/context/       AppContext: data, filters, theme, panels
    src/lib/           stats (calculations), charts (SVG), xlsx (Excel reader)
    scripts/           build-data.mjs

## Ask EMS (chat + PowerPoint)
The "Ask EMS" button (bottom right) opens a chat that answers questions from the loaded bookings and builds a `.pptx`.
It needs no server, API key or AI service: `src/lib/chat.js` matches the question to a known type (revenue, clients, rooms,
days, discounts, segments, comparisons, "create a PPT") and calculates the answer with the same helpers the dashboard uses.
`src/lib/deck.js` turns the slides into a PowerPoint with PptxGenJS, in the browser. Nothing leaves the computer.

### Optional AI key
Settings has an "AI assistant (optional)" card for a Gemini API key. With a key, Ask EMS understands free-form questions and
writes the slide text (plus an executive summary slide). The AI never sees the bookings and never calculates: it only returns a
small JSON query (`src/lib/ai.js` `interpret`) and rewords slides that were already calculated (`polish`), and any sentence with a
number that was not in the supplied figures is thrown away. Client names are replaced with "Client A, B…" unless you tick the box.
Without a key, or when the key is rejected, rate-limited or unreachable, the built-in rules answer exactly as before.
