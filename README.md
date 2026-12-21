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
