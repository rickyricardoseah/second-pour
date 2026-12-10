# Second Pour

Remember what you liked. Know what to order next.

A mobile-first sake and wine tasting journal built for Singapore Supabase Builder Day. The public app is at https://second-pour.ricardoseah.chatgpt.site. The Supabase project is **Second Pour** in Singapore (`ap-southeast-1`).

## Try a pour

Start with the example Hakkaisan Tokubetsu Honjozo, select Fruity and Chilled, and reveal the guide. Give it four stars and choose Yes. Saving suggests Dassai 45 based on the fruity observation. Open My journal to revisit the entry and edit its verdict. The Wine switch offers a Marlborough Sauvignon Blanc example and a different sensory vocabulary.

Entries use this browser's private session. Returning in the same browser works until its site data is cleared. A draft stays on the device if a save fails. The bottle guides and next-bottle suggestions use a six-bottle catalogue. Own-bottle entry is manual.

## Build

Use Node.js 24 and npm. Run `npm ci`, `npm run typecheck` and `npm run build`. The production build emits a self-contained Worker ES module at `dist/server/index.js` with the frontend, original illustrations and fonts embedded.

Run `npm run dev` for the frontend and journal API. To use a separate Supabase project, apply `database/journal.sql` followed by `database/guest-journal.sql`. Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` as server environment variables or in an ignored `.env.local` for development. Use the same two server variables on the deployed Worker.

## Journal ownership

The Worker first requests a Supabase anonymous Auth session. Where enabled, its access and refresh tokens use secure HttpOnly cookies. The private table uses the authenticated user ID for row-level security.

The competition project has the anonymous provider disabled. In this case the Worker generates a random 256-bit browser session, keeps it in a secure HttpOnly cookie, and presents it to Supabase on journal requests. Postgres derives a journal owner ID from the token. Row-level policies enforce ownership for reads, inserts and updates. The Worker only uses a publishable key. The database keeps neither the original token nor any service-role key. Saves reuse each tasting's UUID.

## Verify the live journey

Set `APP_URL` to the HTTPS origin and `CHROMIUM_PATH` to the path of an installed Chromium executable, then run `npm run test:public`. The test creates two isolated QA journals on that deployment and exercises an example sake, manual wine, reload, editing, private reads and a failed-save retry.

## Git history bundle

To restore the delivered standalone Git bundle, run `git clone second-pour.bundle second-pour`. The source zip opens directly in a file manager.
