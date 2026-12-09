# BibliaMap

BibliaMap is a static Bible reference graph explorer. A Rust build-time extractor reads known `.jwpub` assets and writes compact JSON into `frontend/public/generated/<dataset>/`; the React frontend consumes those generated files without parsing `.jwpub` archives in the browser.

## Local Setup

Place the source asset at:

```bash
assets/nwtsty_E.jwpub
```

The repository keeps `.jwpub` files out of Git because they are large source assets and may require separate rights review.

Generate data:

```bash
cargo run -p bibliamap-extractor -- \
  --input assets/nwtsty_E.jwpub \
  --dataset nwtsty \
  --output frontend/public/generated/nwtsty \
  --compact \
  --include-text
```

Generate every known asset in `assets/`:

```bash
./scripts/generate_all_datasets.sh
```

Regenerate only specific assets (keeps the other entries in `datasets.json`):

```bash
./scripts/generate_all_datasets.sh --only assets/nwtsty_E.jwpub --only assets/nwtsty_I.jwpub
```

Generated datasets include verse text when the public chapter pages can be fetched for the publication. Fetching is slow and rate-limited by jw.org (2 concurrent requests, a polite delay, timeouts, retries with exponential backoff and jitter), so `--verse-text-from <dir>` reuses `<dir>/verse-text/*.json` for every chapter whose verse ids and labels still match and fetches only the rest; `--verse-text-no-fetch` never contacts jw.org. The script reuses each dataset's existing verse text by default; set `BIBLIAMAP_REFETCH_TEXT=1` to fetch everything again or `BIBLIAMAP_NO_FETCH=1` to stay offline.

Optional files are listed in each `manifest.json` under `features` (absent on older datasets): `search-index` (`search-index.json`), `verse-degree` (`stats.verse-degree.json`), `chapter-matrices` (`matrices/chapter/*`), `components` (`stats.components.json`), `study-note-text` (`study-notes/*`) and `footnote-text` (`footnotes/*`). Set `BIBLIAMAP_ASSETS_DIR` to read the `.jwpub` files from another directory. The script also rebuilds cross-edition reference diffs in `frontend/public/generated/compare/` with:

```bash
cargo run -p bibliamap-extractor --bin bibliamap-compare -- \
  --generated frontend/public/generated --pair nwt:rbi8
```

### Updating Source Assets

`scripts/fetch_latest_assets.sh` checks the jw.org pub-media API (`https://b.jw-cdn.org/apis/pub-media/GETPUBMEDIALINKS`) for the known publications (`nwtsty` English and Italian, `nwt` English, `Rbi8` English) and compares the published MD5 checksum with the local `assets/*.jwpub`. Only changed files are downloaded: each goes to a temporary file in `assets/`, is verified against the CDN checksum and is then atomically moved into place.

```bash
./scripts/fetch_latest_assets.sh              # download changed assets
./scripts/fetch_latest_assets.sh --dry-run    # only report what is out of date
./scripts/fetch_latest_assets.sh --regenerate # download, then regenerate changed datasets
```

It requires `curl`, `python3` and `md5sum`. Commit the regenerated `frontend/public/generated/` output afterwards; the `.jwpub` files stay untracked.

Run checks:

```bash
cargo fmt --all -- --check
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings

cd frontend
npm ci
npm test
npm run build
```

Run the frontend:

```bash
cd frontend
npm run dev
```

## Timeline Data

Hand-edited data for the upcoming Timeline page lives in `data/timeline/`. It covers regions, places,
groups, people, lineages, events, journeys, territories, prophecies with their fulfilments,
and one writing file per Bible book. Entries are TOML. Detailed territory outlines live in
`territories/shapes/` as GeoJSON files. Check the data after every edit:

```sh
cargo timeline-check --strict
```

The format, date conventions and workflow are in `docs/timeline/data-model.md`; the page brief is in `docs/timeline/design-brief.md`. Agents turning pasted research notes into entries follow `.claude/skills/timeline-ingest/SKILL.md`. `docs/timeline/demo-data.json` is fake data for design mock-ups only.

## Static Deployment

The production container is a static Nginx frontend. Local Docker verification:

```bash
docker compose up --build
```

Then open `http://localhost:8080`.

The deployed domain is `bibliamap.gabudev.cloud`.

## Research submissions service

`crates/bibliamap-submissions` is a small Rust service (axum, SQLite) behind `/api`. Visitors send timeline research through a form. The service stores it, holds suspected spam for review, and notifies the owner about other submissions through Resend. The owner reviews submissions at `/api/admin`, including returning suspected spam to review. Accepted research is turned into timeline data with `review = "pending"`. The design is in `docs/superpowers/specs/2026-12-05-research-submissions-design.md`.

In production it is the second container in `deploy/docker-compose.yml`. Traefik routes ``Host(`bibliamap.gabudev.cloud`) && PathPrefix(`/api`)`` to it (priority 100), so the frontend and the API share one origin and there is no CORS. The image is built from the repo root by `crates/bibliamap-submissions/Dockerfile` (distroless, non-root, no shell) and pushed to GHCR by the same workflow as the frontend.

### Run it locally

Export dummy values in the shell (the secrets need at least 32 characters; nothing is sent while `RESEND_API_KEY=disabled`):

```bash
export RESEND_API_KEY=disabled
export LISTEN_ADDR=127.0.0.1:8787
export DATABASE_PATH="$(mktemp -d)/submissions.sqlite3"
export PUBLIC_BASE_URL=http://127.0.0.1:5173
export MAIL_FROM='BibliaMap <noreply@example.test>'
export MAIL_TO=owner@example.test
export ADMIN_EMAIL=admin@example.test          # CLI default for admin create only
export CHALLENGE_SECRET=dummy-challenge-secret-0123456789abcdef
export SESSION_SECRET=dummy-session-secret-0123456789abcdef0
export CONTROLLER_NAME='Local test'
export PRIVACY_CONTACT=privacy@example.test
cargo run -p bibliamap-submissions          # same as `... -- serve`
cd frontend && npm run dev                  # the dev server proxies /api to 127.0.0.1:8787
```

`cargo run -p bibliamap-submissions -- --health` (with the same `LISTEN_ADDR`) is the container's health check: it exits 0 when `/api/health` answers `ok`, which needs `SELECT 1` to succeed on the database.

### Production notes

- **Networking.** The client key (rate limits) trusts `X-Forwarded-For` only when the peer is loopback or a private address. Traefik must therefore reach the container over the private Docker network (`vps-reverse`), and the container port is never published: no `ports:` for this service. Otherwise every client is keyed as the proxy, or a spoofed header counts as the client.
- **Data.** The SQLite database is on the named volume `bibliamap-submissions-data` (`/data`). Daily backups are written to `/data/backups` on the same volume, kept for today and the previous six UTC dates (directory `0700`, files `0600`). As the privacy notice explains, purged submissions can stay in backups for up to 7 more days. These copies cannot protect against loss of the volume.
- **Secrets.** Only the VPS `.env` (next to `docker-compose.yml`, mode `0600`) holds them. The deploy workflow creates an empty file if missing and never writes into it. The workflow never sees the values.
- **Rotating `CHALLENGE_SECRET` invalidates every receipt link.** Contributors' private links are derived from it (with the submission id, a per-submission generation and a random per-submission nonce; only a hash is stored), so the service can put the link in mail. After a rotation every existing link stops working. Mail still goes out, queued mail included, but without the link: contributor mail tells them to open the private link they kept, and the owner notice says "Private link unavailable (server key changed)". The owner can make a new link per submission (admin, **New receipt link**) and pass it on. Rotate it only if it leaked.
- **Treat `CHALLENGE_SECRET` like the database itself.** With the database it opens every live receipt link. Use a separate value per environment, never reuse it in CI or tests, and keep it out of logs and backups that leave the server.

### Launch checklist (owner)

1. Create a Resend API key with sending access only, restricted to the `gabudev.cloud` domain (the sending domain must be verified: DKIM, SPF, DMARC). In the Resend dashboard, confirm that open and click tracking is off for the sending domain: tracking would add a pixel and send the receipt and reset links through Resend's redirector.
2. Fill the VPS `.env` in the work folder. Names (no values here): `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_TO`, `CHALLENGE_SECRET`, `SESSION_SECRET` (both secrets at least 32 random characters, e.g. `openssl rand -hex 32`), `CONTROLLER_NAME`, `PRIVACY_CONTACT`. The non-secret defaults (`DATABASE_PATH`, `PUBLIC_BASE_URL`, `GLOBAL_DAILY_LIMIT`, `RUST_LOG`) are in the compose file. The service refuses to start if a required value is missing (`config: <NAME> is not set`). `RUST_LOG` controls submissions-service diagnostics (default `info`). Dependency diagnostics stay off to protect private URLs.
3. Start it (`docker compose up -d`) and check that `docker compose ps` shows `bibliamap-submissions` as healthy. Then create the admin account. Set `ADMIN_EMAIL` in the VPS configuration for the CLI command below, or pass `--email` to `admin create`. The server does not need `ADMIN_EMAIL` to start. The distroless image has no shell, and `-T` turns off the TTY so the piped line reaches the binary; the password is never echoed or kept in shell history. Do not use a bare `docker compose exec ... admin create`: it would echo the password or drop the pipe.

   ```bash
   read -rs PW && printf '%s\n' "$PW" | docker compose exec -T bibliamap-submissions bibliamap-submissions admin create; unset PW
   ```

4. Create the privacy mailbox given in `PRIVACY_CONTACT`; it must exist and be read.
5. Sign in to `/api/admin` once with Firefox and once with Safari on the live site. The `Origin` check on form POSTs and the webmail link hop were verified only in Chromium.
6. Turn off Traefik access logging for `/api/receipt/`, `/api/admin/reset/` and `/research/status/`, or filter those paths and any Referer values containing them before writing or shipping logs. These URLs contain private tokens. If there is no way to exclude them, turn off the access log for the affected routers.
7. Check the client rate-limit key on the live site. The service uses the rightmost `X-Forwarded-For` value from Traefik. If Cloudflare or another proxy sits in front, configure its addresses in Traefik's `forwardedHeaders.trustedIPs` and verify that the value reaching the API represents the visitor rather than the edge. Otherwise visitors can share one quota.
8. After deploy, smoke-test mail on the live site. Submit research with a test address and check that the owner notice arrives. Check that it carries the whole submission and the contributor's private link, and that the link opens the receipt. From admin, ask a question and check that the contributor's mail has the question and the same link. Answer on the receipt and check the owner's mail. Run forgot-password and check that the reset mail arrives. Then withdraw the test submission using its receipt.
9. Open items of design section 9:
   - the **[legal check]** list of the study (section 6.12): Art. 9 and explicit consent, household exemption, Resend on the DPF list and the status of appeal C-703/25 P, age threshold, record of processing and DPIA, final wording of notice, consent and licence in EN/IT/PT, licence wording against Italian copyright law;
   - the controller name and the privacy contact address shown on the site (`CONTROLLER_NAME`, `PRIVACY_CONTACT`);
   - whether the site is public (nginx still sends `noindex`).
