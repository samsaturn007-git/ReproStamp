# Verified release handoff

The annotated `hosted-demo-rc.1` tag identifies `9d901abc608496284590b2caf63d5d98c7d8f0b6`. Both Linux AMD64 workflows passed on that exact commit. Use the local release launcher for day-to-day operation. The commands below reproduce the original CI environment. [Local release guide](LOCAL_RELEASE.md) · [Release tag](https://github.com/samsaturn007-git/ReproStamp/tree/hosted-demo-rc.1) · [Hosted release checks](https://github.com/samsaturn007-git/ReproStamp/actions/runs/45440477070) · [Starter checks](https://github.com/samsaturn007-git/ReproStamp/actions/runs/45440476886) · [PRD-11 release record](IMPLEMENTATION_STATUS.md#prd-11)

## Install the tested revision

Use a fresh Linux AMD64 checkout. CI used Ubuntu 24.04, Python 3.12.16 with `venv`, and Node.js 22.23.5 with npm 10.9.9. Install Git, Bash, and a running native Linux AMD64 Docker Engine with the Docker Compose plugin. The hosted checks used Docker Engine 28.0.4 and Compose 2.38.2. The operator needs Docker access. The local Compose service uses PostgreSQL 18.7 and binds to `127.0.0.1:55432`. Provisioning needs access to PyPI, npm, the Microsoft Container Registry, and Docker Hub.

The tag annotation lists the CI runs. The SHA check verifies the checkout before installation. Run the setup and build from the new checkout's root.

```sh
git clone https://github.com/samsaturn007-git/ReproStamp.git reprostamp-release
cd reprostamp-release
git show --no-patch hosted-demo-rc.1
git checkout --detach hosted-demo-rc.1
test "$(git rev-parse HEAD)" = '9d901abc608496284590b2caf63d5d98c7d8f0b6' || exit 1

./scripts/setup.sh --all-browsers
.venv/bin/python scripts/prepare-checkout.py
.venv/bin/python scripts/prepare_fixture.py shipping
.venv/bin/python scripts/setup_prd03.py --release
.venv/bin/python -m reprostamp.control migrate
NEXT_TELEMETRY_DISABLED=1 npm --prefix dashboard run build
```

`setup_prd03.py --release` installs the packaged CLI and control plane into `.venv`, installs the dashboard from its npm lockfile, and generates its client from the installed API. Release builds use the production PostgreSQL queue. The app fixtures, independent harnesses, and prewarmed caches remain separate. The app and harness workloads use the pinned Playwright image and run with loopback-only networking.

The [Python release lock](../requirements/hosted-release.lock) covers the control plane and wheel build tools. The [dashboard lock](../dashboard/package-lock.json) and [smoke test lock](../tools/runner-smoke/package-lock.json) pin the host JavaScript dependencies. The [checkout app lock](../fixtures/checkout/app/package-lock.json), [comparison harness lock](../harness/checkout/package-lock.json), and starter's [npm lock](../src/reprostamp/starter_assets/template/package-lock.json) and [Python lock](../src/reprostamp/starter_assets/template/requirements.lock) govern the isolated workloads.

The [Playwright image](../tools/runner-smoke/image.txt) is pinned to index digest `sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579`. Its Linux AMD64 manifest is `sha256:766137e2d9caad4744187e53cdc89320ba6f2eb57cff097374020944b44dd0a9`. [PostgreSQL image pin](../compose.prd03.yml)

## Reproduce the release gates

Run these commands from the installed checkout. Host Chromium and its Ubuntu system dependencies power the dashboard acceptance test. That Playwright install step can use `sudo` to install system packages and needs access to the Playwright download servers and Ubuntu repositories.

```sh
.venv/bin/python tests/prd02_exit_gate.py
node tools/runner-smoke/node_modules/@playwright/test/cli.js install --with-deps chromium
.venv/bin/python tests/prd03_exit_gate.py
.venv/bin/python tests/prd08_exit_gate.py --mock-only --cache .reprostamp/ci-starter-cache
.venv/bin/python tests/prd09_exit_gate.py --cache .reprostamp/ci-starter-cache
```

The tagged CI runs recorded the checkout SHA, dependency lock hashes, installed Python versions, and Docker image ID. Their artifacts contain the fixture receipts, dashboard recovery evidence, and deterministic starter results. New browser validation runs locally using the commands above. [Archived release workflow](https://github.com/samsaturn007-git/ReproStamp/blob/9d901abc608496284590b2caf63d5d98c7d8f0b6/.github/workflows/hosted-release.yml) · [Archived starter workflow](https://github.com/samsaturn007-git/ReproStamp/blob/9d901abc608496284590b2caf63d5d98c7d8f0b6/.github/workflows/starter.yml)
