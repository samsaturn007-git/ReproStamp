<p align="center">
  <img src="dashboard/public/reprostamp.svg" width="86" height="86" alt="ReproStamp logo">
</p>

<h1 align="center">ReproStamp</h1>

<p align="center"><strong>Reproduce a bug on one commit. Verify the fix on another.</strong></p>

<p align="center">
  <a href="https://samsaturn007-git.github.io/ReproStamp/"><strong>Live demo</strong></a> ·
  <a href="docs/demo/README.md">Checkout walkthrough</a> ·
  <a href="#explore-a-receipt-locally">Run locally</a> ·
  <a href="docs/GUIDE.md">Operator guide</a> ·
  <a href="docs/demo/github-evidence.md">GitHub checks</a>
</p>

A checkout patch turns a $110 charge into $90. How can a reviewer tell whether the test would have caught the original mistake?

ReproStamp runs an independent Playwright suite against two Git commits in Chromium, Firefox and WebKit. It saves the results, screenshots, logs and traces in a **verification receipt**. Open it offline, compare two proposed fixes, or replay the case on another machine.

[![ReproStamp showing the checkout fix, six expected baseline failures and 12 passing candidate checks](docs/images/checkout.png)](https://samsaturn007-git.github.io/ReproStamp/)

## Why is this run verified if six checks failed?

The demo shop adds a $10 discount to the order instead of subtracting it. The receipt includes a control case without a coupon, so a patch that simply subtracts $10 from every order would fail too.

| Checkout | Original | Ineffective patch | Fix |
| --- | ---: | ---: | ---: |
| With `SAVE10` | $110.00 | $110.00 | **$90.00** |
| Without a code | $100.00 | $100.00 | $100.00 |

Each browser tried each version twice. All six original discount checks reproduced the bug. The fix passed every discount check and kept the regular price intact. The ineffective patch finished running too, with a verdict of `FAILED`.

[Inspect all 12 attempts for the fix](docs/demo/README.md) · [Compare both pull requests](docs/demo/github-evidence.md) · [Download the reviewed ZIP](https://raw.githubusercontent.com/samsaturn007-git/ReproStamp/f318f09789796f00893a03bdad4b31dcb3ca6fa9/docs/demo/checkout-receipt.zip)

## Trace a verdict in the code

Follow the same checkout case across three boundaries.

1. [Runner](src/reprostamp/runner.py) · Inspect how a browser attempt ends. An interrupted run and a completed test with a failed assertion carry different evidence.
2. [Verdict](src/reprostamp/verdict.py) · Compare the original and candidate outcomes. A passing candidate is meaningful only when the original reproduced the expected failure.
3. [Receipt](src/reprostamp/receipt.py) · Follow the evidence into the portable report. The [integrity checks](src/reprostamp/integrity.py) let a reviewer examine the saved files during replay.

## What the runner writes

| File | What to check |
| --- | --- |
| `receipt.md` | Read the verdict and browser matrix during code review. |
| `result.json` | Inspect individual attempts, commit IDs and case outcomes programmatically. |
| `receipt.zip` | Open the evidence in the explorer and check the bundle’s integrity before sharing it. |

The [Python CLI](src/reprostamp/cli.py) prepares the two checkouts and verifies saved bundles. Playwright runs in a Linux container. The [Next.js and TypeScript explorer](dashboard/) reads ZIP files in the browser. The full run dashboard adds FastAPI and PostgreSQL for run history. You can inspect a saved receipt without those services.

## Explore a receipt locally

Clone the repository with Git. With Python 3.12 or newer you can check the three saved receipts immediately, without installing packages or starting Docker.

```sh
git clone https://github.com/samsaturn007-git/ReproStamp.git
cd ReproStamp
python3 scripts/verify_demo_evidence.py --summary
```

Look for two `VERIFIED` rows for the fix, one per CPU architecture, and a `FAILED` row for the ineffective patch. All three integrity checks should pass. A valid bundle can document a failed fix.

[See the GitHub Actions receipt checks](https://github.com/samsaturn007-git/ReproStamp/actions/workflows/demo.yml)

To open the interactive explorer, use Node.js 22.12+ and npm from the repository root.

```sh
npm --prefix dashboard ci
npm --prefix dashboard run dev -- --port 3217
```

Open [the receipt explorer](http://127.0.0.1:3217/explore). The samples work without Docker, sign-in or API keys.

- **Expand Chromium** under `checkout.discount` to see what the browser charged and open the failure screenshot.
- **Compare receipts** to see exactly which checks changed between the unsuccessful patch and the fix.
- **Open ZIP** to inspect a local comparison in the browser. Imported files stay in the tab. [Preview limits and mobile guide](docs/GUIDE.md#explore-a-receipt-locally)

![Comparison of two candidates with both Chromium attempts expanded, showing the $110 failure and subsequent pass](docs/images/comparison.png)

## Verify the checkout fix

For a fresh run, use Git, Python 3.12+, Node.js 22.12+, npm and Docker running Linux containers. Setup downloads the pinned browser image and dependencies. The fixture script creates a local Git repository with the two example commits.

Run `./scripts/demo.sh` on macOS or Linux for the complete checkout demo. To run each step yourself, use the following commands.

```sh
./scripts/setup.sh --all-browsers
.venv/bin/python scripts/prepare-checkout.py

out=".reprostamp/results/checkout-$(date +%Y%m%d-%H%M%S)"
.venv/bin/reprostamp compare \
  --repo .reprostamp/checkout/repo \
  --base checkout-base --head checkout-fixed \
  --profile profiles/checkout.json --out "$out"

.venv/bin/reprostamp verify "$out/receipt.zip"
```

Expect **12 attempts, 24 case outcomes and a `VERIFIED` verdict**. Read `receipt.md` for the matrix, `result.json` for structured data or open `receipt.zip` in the explorer.

### Read the verdict

Execution tells you whether the runner finished. Assertions tell you what happened in each browser. The verdict evaluates the whole comparison.

| Verdict | Meaning | CLI exit |
| --- | --- | ---: |
| `VERIFIED` | The original failure reproduced and the candidate passed all required checks. | 0 |
| `FAILED` | The candidate repeatedly failed an assertion or introduced a regression. | 1 |
| `INCONCLUSIVE` | Evidence was missing, results varied, the original bug did not reproduce or conditions differed. | 3 |
| `POLICY_BLOCKED` | The proposed run fell outside the approved profile. | 4 |

Invalid usage, output or bundles return exit code 2. A successful `verify` checks receipt integrity, including for a failed patch. Compare the payload digest with a trusted copy to establish which receipt you received. [Verify, replay and compare receipts](docs/GUIDE.md#verify-and-replay-a-receipt)

## Use it on your project

Start with an approved React and TypeScript Vite repository, a committed npm lockfile and a separate Playwright harness. The owner defines the expected failure, required regressions and editable paths in a [profile](profiles/checkout.json). The runner exports committed files into disposable storage. The application and tests communicate over loopback with external networking disabled during comparison.

Keep profiles, tests, caches and evidence outside the application checkout. Only run approved workloads on an operator-controlled machine.

| Goal | Guide |
| --- | --- |
| Register another repository | [Shipping threshold example](docs/GUIDE.md#onboard-the-shipping-repository) |
| Start and monitor runs, search history or download evidence | [Current dashboard](docs/GUIDE.md#run-the-development-dashboard) · [Pinned release and backups](docs/LOCAL_RELEASE.md) |
| Review a pull request | [GitHub App setup](docs/GUIDE.md#run-the-github-pilot) · [Evidence for the tested commit](docs/demo/github-evidence.md) |
| Investigate a regression | [Five-attempt replay](docs/GUIDE.md#replay-a-failing-case) · [Visual and accessibility changes](docs/GUIDE.md#review-visual-and-accessibility-changes) |
| Evaluate a proposed repair or generated app | [Repair suggestions](docs/GUIDE.md#review-a-repair-suggestion) · [Task tracker experiments](docs/PRD09_EVALUATION.md) |

The screenshots show the dashboard on `main`. The pinned local release uses an earlier dashboard. Use the development instructions above for the receipt explorer.

[Product plan](docs/PRODUCT_PLAN.md) · [Test commands and observed results](docs/IMPLEMENTATION_STATUS.md) · [Worker recovery experiment](docs/ADR-PRD10-workflow-engine.md)
