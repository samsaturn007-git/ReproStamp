# Run the verified release on your machine

On macOS or Linux, use Git, Python 3.12+, Node.js 22.12+ with npm, and a running local Docker engine with Compose and Linux containers. Provisioning downloads dependencies and the pinned images. Comparisons use the prewarmed cache and loopback-only networking.

```sh
python3 scripts/local_release.py prepare
python3 scripts/local_release.py serve
```

`prepare` checks `hosted-demo-rc.1` against `9d901abc608496284590b2caf63d5d98c7d8f0b6`, creates a separate local release checkout, installs the packaged control plane, provisions both approved fixtures, and builds the production dashboard. `serve` starts the API, one worker, and the dashboard with the checkout's PostgreSQL service. Open [the owner dashboard](http://127.0.0.1:3100), read the password from the file printed by the launcher, and select **New run**. [Release CI and dependency pins](HOSTED_RELEASE.md)

The dashboard, API, and PostgreSQL bind to `127.0.0.1` on ports `3100`, `8000`, and `55432` respectively. Set `serve --port` to change the dashboard port. If the PostgreSQL port is in use, set `REPROSTAMP_PG_PORT` to a free port consistently for prepare, serve, and backup. Watch service and queue logs in the launcher's terminal and check disk use with `df -h .` and `du -sh .reprostamp/local-release-hosted-demo-rc.1`. The dashboard shows queues, attempts, and evidence expiry. Evidence is retained for 30 days after completion.

Press **Ctrl+C** to stop the stack. Run `serve` again to restart it with the same data. Wait for the queue to drain before a planned restart or backup. Release data lives under the verified checkout's `.reprostamp/prd03/` directory and its checkout-specific Docker volume.

## Back up the database and evidence

Stop the launcher after pending runs finish. Pass a fresh output directory to the backup command.

```sh
python3 scripts/local_release.py backup .reprostamp/owner-backup-20261210
```

The command starts PostgreSQL if needed, checks the queue is idle, and saves a custom-format database dump, an evidence archive, the release SHA, and checksums. Keep the directory private. Retain the release and approved input assets referenced by saved runs.

To restore the pair, prepare the same release in a separate checkout. Leave its launcher stopped and confirm its runs database and evidence directory are empty. Set `backup` to the backup directory and run the following from the target project root. Use a different `REPROSTAMP_PG_PORT` if the source stack is running.

```bash
release="$PWD/.reprostamp/local-release-hosted-demo-rc.1"
project="reprostamp-prd03-$(python3 -c 'import hashlib, os, sys; from pathlib import Path; print(hashlib.sha256(os.fsencode(Path(sys.argv[1]).resolve())).hexdigest()[:12])' "$release")"
pg=(docker compose --project-name "$project" --env-file /dev/null --file "$release/compose.prd03.yml")
(cd "$backup" && shasum -a 256 -c SHA256SUMS) || exit 1
test "$(git -C "$release" rev-parse HEAD)" = "$(cat "$backup/release.sha")" || exit 1
"${pg[@]}" up --wait postgres || exit 1
"${pg[@]}" exec -T postgres pg_restore -U reprostamp -d reprostamp --clean --if-exists --single-transaction --exit-on-error --no-owner --no-privileges < "$backup/database.dump" || exit 1
tar -xzf "$backup/evidence.tar.gz" -C "$release/.reprostamp/prd03" || exit 1
"${pg[@]}" stop postgres
```

Start the target launcher, sign in with the target's owner password, and download and verify the restored receipt. PRD-14 includes the separate-instance restore rehearsal.

## Run the local release exit gate

After preparing the pinned release, install host Chromium for the acceptance browser. The comparison itself still runs in the pinned Docker image.

```sh
release=.reprostamp/local-release-hosted-demo-rc.1
node "$release/tools/runner-smoke/node_modules/@playwright/test/cli.js" install chromium
node tests/prd12_local.cjs .reprostamp/prd12-local-gate
```

The gate launches the tagged production stack, submits checkout through the dashboard, verifies reconnect and anonymous access boundaries, checks all 12 attempts, restarts the stack, and verifies the same receipt offline. It saves the receipt, timeline, and service logs in the evidence directory.
