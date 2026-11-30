# Kabati

Your favourite shops, sorted. Kabati is a web app that installs on a phone's home screen (Safari → Share → Add to Home Screen).

## How it's built

Everything runs on Cloudflare:

- `public/` – the app people see: `index.html`, the icon set, `manifest.webmanifest` (makes it an installable app) and `sw.js` (helps it open on a weak connection).
- `src/worker.js` – the server. It answers `/api/...` (sign-in, photos) and serves photos at `/photos/...`.
- `src/schema.js` – the database tables. They are created automatically the first time the server runs.
- **D1** (database `kabati`) and **R2** (photo storage `kabati-photos`) are created automatically on the first deploy.

## Settings (Cloudflare → Workers & Pages → kabati → Settings → Variables and Secrets)

Never paste these into a chat. Type them only into Cloudflare.

| Name | Type | What it is |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Text | From Google Cloud → APIs & Services → Credentials → your OAuth client. |
| `GOOGLE_CLIENT_SECRET` | Secret | From the same OAuth client. |
| `RESEND_API_KEY` | Secret | Later, once Kabati has its own domain: turns on sign-in with an email code. |
| `KABATI_WA` | Variable | Kabati's WhatsApp number (e.g. 254700000000). Turns on the "Confirm on WhatsApp" button for sellers. |
| `WA_VERIFY_TOKEN` | Secret | Any long random text; the same text goes in Meta's webhook settings. |
| `WA_APP_SECRET` | Secret | The Meta app's App Secret, so Kabati only trusts messages Meta signed. Webhook URL: `/api/wa/webhook`. |
| `EMAIL_FROM` | Text | Later, with the key above, e.g. `Kabati <hello@yourdomain.com>`. |

`ADMIN_EMAILS` is set in `wrangler.jsonc` (19kabati88@gmail.com). Only these emails see the Admin side.

## Running on a computer

```
npm install
npm run dev        # http://localhost:8787, email codes are shown on screen instead of emailed
```
