# Second Pour

Remember what you liked. Know what to order next.

A mobile-first sake and wine tasting journal built for Singapore Supabase Builder Day. The public app is at https://second-pour.ricardoseah.chatgpt.site. The Supabase project is **Second Pour** in Singapore (`ap-southeast-1`).

## Try a pour

Start with the example Hakkaisan Tokubetsu Honjozo, select Fruity and Chilled, and reveal the guide. Give it four stars and choose Yes. Saving suggests Dassai 45 based on the fruity observation. Open My journal to revisit the entry and edit its verdict. The Wine switch offers a Marlborough Sauvignon Blanc example and a different sensory vocabulary.

Entries use this browser's private session. Returning in the same browser works until its site data is cleared. A draft stays on the device if a save fails. The bottle guides and next-bottle suggestions use a six-bottle catalogue. Choose **Use my own bottle** to photograph a label, upload a photo, or type the details. Single-label uploads are read automatically. If the reader detects several distinct labels, tap a numbered label to read its area. **Adjust label area** lets you correct a missed or imprecise detection. Review the proposed name and printed facts, then use or edit them before tasting. The guide stays hidden until Reveal.

Each toggle also offers **Scan sample sake label** or **Scan sample wine label** on the first screen. These original illustrated bottles go through JPEG preparation and the neural reader. Confirmable text fills the bottle fields, and the existing catalogue supplies the guide and the next-bottle recommendation after the visitor tastes.

## Label photos

JPEG, PNG, WebP and HEIC/HEIF files up to 48 MiB are accepted. The browser orients the image, decodes HEIC where needed, and sends a JPEG crop with a maximum 2,000-pixel long edge. The Worker validates and re-encodes it to a maximum 1,600-pixel edge and 700 KiB, stripping image metadata. Only the confirmed bottle details enter the journal.

The available no-key reader uses Tesseract's neural text recognition. English and Japanese models load on demand. Its source text and printed fields are displayed for review. A catalogue match needs identifying evidence. Stylized lettering, low resolution and obscured text can require a closer crop or a manual name.

The optional hosted reader uses OpenAI vision when a server-side key and the daily allowance database are both configured. The interface identifies the provider before sending a crop. A deployment-wide allowance of 100 hosted calls per UTC day bounds usage. When no hosted call is available, the same normalized crop goes to the browser reader. No vision credential is included in frontend assets. The allowance table holds daily counts only.

## Build

Use Node.js 24 and npm. Run `npm ci`, `npm test`, `npm run typecheck` and `npm run build`. The production build emits a self-contained Worker ES module at `dist/server/index.js` with the frontend, original illustrations and fonts embedded.

Run `npm run dev` for the frontend and journal API. To use a separate Supabase project, apply `database/journal.sql` followed by `database/guest-journal.sql`. Configure `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` as server environment variables or in an ignored `.env.local` for development. Use the same two server variables on the deployed Worker.

## Journal ownership

The Worker first requests a Supabase anonymous Auth session. Where enabled, its access and refresh tokens use secure HttpOnly cookies. The private table uses the authenticated user ID for row-level security.

The competition project has the anonymous provider disabled. In this case the Worker generates a random 256-bit browser session, keeps it in a secure HttpOnly cookie, and presents it to Supabase on journal requests. Postgres derives a journal owner ID from the token. Row-level policies enforce ownership for reads, inserts and updates. The Worker only uses a publishable key. The database keeps neither the original token nor any service-role key. Saves reuse each tasting's UUID.

## Verify the live journey

Set `APP_URL` to the HTTPS origin and `CHROMIUM_PATH` to the path of an installed Chromium executable, then run `npm run test:public`. The test creates two isolated QA journals on that deployment and exercises an example sake, manual wine, reload, editing, private reads and a failed-save retry.

Run `npm run test:labels` with the same environment for a generated test label. To use another photo, set `LABEL_FILE` to its path, `LABEL_KIND` to Sake or Wine, and optionally `EXPECTED_BOTTLE` to the expected name. Each run starts with a new browser session.

Three independent mobile QA runs used producer photos from [Dassai](https://dassai.com/en/files/dassai45.jpg) and [Loosen Bros. USA](https://loosenbrosusa.com/wp-content/uploads/2026/11/Wittmann-100-Hills-Riesling-2025-Label.png). They also covered a stylized [alcohol-removed wine label](https://loosenbrosusa.com/wp-content/uploads/2023/12/Dr-Lo-Riesling-with-Bubbles-Label-1-1.jpg), file-size recovery, and a two-bottle lineup. Producer photos were used for testing only.

## Git history bundle

To restore the delivered standalone Git bundle, run `git clone second-pour.bundle second-pour`. The source zip opens directly in a file manager.
