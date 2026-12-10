# GrowSpace Planning Studio

GrowSpace is a React single-page application built with Vite. Its Express API runs on Node.js and stores shared plans in Supabase PostgreSQL.

## Features

- Admin sign-in backed by a server-only password hash and signed HttpOnly session cookie.
- Greenhouse space planning with validation, draggable 2D beds, auto-arrange, and interactive 3D preview.
- Growing-media, planting-capacity, and material cost estimates using the cited catalog in `data/material-catalog.json`.
- Shared saved plans, PDF reports, and Excel workbooks.
- Plant reference library, dashboard, and project information pages.

## Requirements

- Node.js 20 or newer.
- A Supabase project with the SQL in `supabase/schema.sql` applied.
- A deployment target that supports Express on Node.js, such as Vercel.

## Local development

1. Install dependencies:
   ```sh
   npm install
   ```
2. Create a Supabase project and run `supabase/schema.sql` in its SQL editor.
3. Copy `.env.example` to `.env`. Fill in `SUPABASE_URL` and the **server-only** `SUPABASE_SERVICE_ROLE_KEY`.
4. Create an admin password hash with:
   ```sh
   npm run hash-password
   ```
   Put the printed hash in `ADMIN_PASSWORD_HASH`. Set `ADMIN_USERNAME` and a random `SESSION_SECRET` of at least 32 characters. Do not commit `.env` or expose the service-role key to Vite/client code.
5. Start the API and frontend in separate terminals:
   ```sh
   npm run dev:server
   npm run dev
   ```
6. Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

To migrate saved plans from the previous PHP version, keep the exported `data/legacy-plans.json` file in place, configure the Supabase variables, and run:
```sh
npm run import:plans
```
The importer safely upserts plans by ID; rerunning it will not create duplicates.

## Deploy to Vercel + Supabase

Import the Git repository into Vercel. The root `index.js` exports the Express app as a Vercel Function, while Vite builds static files into `public/`.

Use the Express framework preset and set the build command to:
```sh
npm run build
```

Set these project environment variables in Vercel (Production, and Preview if needed):

- `NODE_ENV=production`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `ADMIN_USERNAME`
- `ADMIN_PASSWORD_HASH`
- `SESSION_SECRET` (at least 32 random characters)

Vercel serves built assets from `public/` and routes API requests to the Express Function. The Supabase service-role key is used only by the server; do not add it to `VITE_*` variables or commit `.env`. Run the schema before deploying. After deployment, verify `/api/health`, then sign in and test saving and reopening a plan.

## Validation commands

```sh
npm test
npm run build
```

## Planning assumptions

- Greenhouse dimensions and material prices are estimates; confirm them on-site and with suppliers.
- Crop spacings are illustrative, not agronomic recommendations.
- Layouts are schematic and are not construction or safety drawings.
- Saved plans are shared in this single-admin prototype. Do not store sensitive or personal information.
