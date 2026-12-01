# Build tools (reference)

`public/index.html` is generated: `build_cf_front.py` takes the test-version prototype (`prototype/index.html`), applies patches, and injects `parts/*.js`. Paths inside the script point to the original cloud session (`/home/claude/...`); adjust them before running. Small changes can also be made directly in `public/index.html`, but they will be lost if the build is run again without carrying them over to the script.

`tests/` holds the Playwright scripts used against `wrangler dev --local --var DEV_SHOW_CODES:1 --port 8787` (reset with `rm -rf .wrangler/state` before each).
