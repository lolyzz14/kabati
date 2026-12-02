# Build tools (reference)

`public/index.html` is generated: `build_cf_front.py` takes the test-version prototype (`prototype/index.html`), applies patches, and injects `parts/*.js`. Run it from the repo root: `python3 tools/build_cf_front.py` (paths are relative now). Stage 5 (Trust & Admin) front-end code is in `parts/trust.js`; its server code is `src/trust.js`. Small changes can also be made directly in `public/index.html`, but they will be lost if the build is run again without carrying them over to the script.

`tests/` holds the Playwright scripts used against `wrangler dev --local --var DEV_SHOW_CODES:1 --port 8787` (reset with `rm -rf .wrangler/state` before each).

Stage 5 tests: `tests/api_trust.py`, then `tests/ui_trust_cf.py` and `tests/ui_trust2.py` on the same state (they need `npx wrangler` for a few direct database edits that fast-forward the 24/48-hour timers).

Stage 6a (Plans): front end in `parts/plans.js`, server in `src/plans.js`. Test: `tests/api_plans.py` (start wrangler with `--test-scheduled` too, so the test can run the 7am reminders).
M-Pesa prompt for Pro (Daraja STK push) is in `src/plans.js`. It turns on when the MPESA_* settings are in Cloudflare. For local tests add `--var MPESA_ENV:fake --var MPESA_CB:testcb` (no network; phones ending 0000 cancel).
Stage 6b (Bales move to Pro): free shops open bales and link pieces but only get the money-back bar for the current bale, plus an upgrade note; Pro sees everything (`src/bales.js` uses `isPro` from `src/plans.js`; front end in `parts/bales.js`). Test: `tests/api_bales_pro.py`. (`tests/ui_bale.py` is from before 6b and expects a Pro shop.)
Typed M-Pesa codes are matched to Till payments sent by Safaricom (Daraja C2B, `/api/pay/c2b/<MPESA_CB>/confirm`). Connect once in Admin → Pro → "Connect Till to Kabati". A 15-minute cron flags codes not found after 30 minutes. Tests: `tests/api_plans.py` (no Safaricom keys) and `tests/api_plans_auto.py` (pretend Safaricom: `--var MPESA_ENV:fake --var MPESA_CB:testcb`).
Stage 6d (Rider link, Pro): server in `src/riders.js` (rider links, saved riders), the rider's own small page is `public/rider.html` (served at `/r/<link>` by the worker, no app or sign-in), seller buttons in `parts/rider.js`. One link per rider per day; the delivery-code check is shared with the shop's box (`useCode` in `src/orders.js`). Tests: `tests/api_rider.py` (38 checks, uses `npx wrangler d1 execute`) and `tests/ui_rider_cf.py` (16 checks). Note: `tests/api_plans.py` is out of date since the code-only Pro payments commit (stops at `planPayIn`), same before 6d.
