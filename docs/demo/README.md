# Checkout verification walkthrough

The `SAVE10` promo should take $10 off a $100 order. The original checkout added $10 instead. ReproStamp ran the same checkout tests against the baseline and the fix in Chromium, Firefox, and WebKit.

- With `SAVE10`, the baseline charged **$110.00** and the fix charged **$90.00**.
- Without a promo, both charged **$100.00**.

**Execution state** Completed · **Verification verdict** `VERIFIED`

The discount assertion failed in all six baseline attempts and passed in all six candidate attempts. The full-price assertion passed in every attempt.

[Download the verified receipt ZIP](https://raw.githubusercontent.com/samsaturn007-git/ReproStamp/f318f09789796f00893a03bdad4b31dcb3ca6fa9/docs/demo/checkout-receipt.zip)

[Follow the GitHub pull requests and receipt-backed statuses](github-evidence.md).

- **Run ID** `04d96240627054a8913b489cac606c4a`
- **Baseline commit** `d3e8d0413daf4064085e7713206c3fa937d95b15`
- **Candidate commit** `51a49a82f83c56b84547a01ba80d883abb5f0943`
- **Receipt payload SHA-256** `e18f6d5d668ca9a392b66500a9cb32f4d22493e20f2d7a4a7964c38dfd089bf5`

## All 12 browser attempts

Each browser ran two attempts on the base commit and two on the fix. **Promo** checks the total with `SAVE10`. **Regular** checks the full price without a code. These builds ran in the pinned `linux/arm64` runner.

### Chromium `159.0.8154.6`

| Run | Promo | Regular |
| --- | --- | --- |
| Base 1 | Failed | Passed |
| Base 2 | Failed | Passed |
| Fix 1 | Passed | Passed |
| Fix 2 | Passed | Passed |

### Firefox `159.0`

| Run | Promo | Regular |
| --- | --- | --- |
| Base 1 | Failed | Passed |
| Base 2 | Failed | Passed |
| Fix 1 | Passed | Passed |
| Fix 2 | Passed | Passed |

### WebKit `27.2`

| Run | Promo | Regular |
| --- | --- | --- |
| Base 1 | Failed | Passed |
| Base 2 | Failed | Passed |
| Fix 1 | Passed | Passed |
| Fix 2 | Passed | Passed |

## Inspect the baseline failure

The first Chromium baseline attempt captured `SAVE10` applied to the order with a total of $110.00. The same attempt’s Playwright trace is inside the receipt at `chromium/base/attempt-1/checkout.discount/trace.zip`. Extract that trace and open it in a local Playwright Trace Viewer.

![Chromium baseline checkout showing SAVE10 applied and an order total of $110.00](checkout-baseline.png)

## Verify offline and replay locally

Save the downloaded `checkout-receipt.zip` and set `receipt` to its absolute path. Use Git and Python 3.12 or newer to install the CLI from the tested release. After installation, `verify` reads the ZIP offline, checks its contents, and reports the recorded verdict separately. Compare the reported payload SHA-256 with the value above.

```sh
git clone --branch hosted-demo-rc.1 --single-branch https://github.com/samsaturn007-git/ReproStamp.git reprostamp-replay
cd reprostamp-replay
python3 -m venv .venv
.venv/bin/python -m pip install .
receipt="$HOME/Downloads/checkout-receipt.zip"
.venv/bin/reprostamp verify "$receipt"
```

Run new comparisons on your machine. For a matching replay, use Node.js 22.12 or newer with npm and a Docker engine running `linux/arm64` containers. Setup provisions the pinned browser image and dependencies. The replay itself uses the local cache and loopback networking.

```sh
./scripts/setup.sh --all-browsers
.venv/bin/python scripts/prepare-checkout.py
replay_out=".reprostamp/results/demo-replay-$(date +%Y%m%d-%H%M%S)"
.venv/bin/reprostamp replay "$receipt" \
  --repo .reprostamp/checkout/repo --profile profiles/checkout.json --out "$replay_out"
.venv/bin/reprostamp diff-receipts "$receipt" "$replay_out/receipt.zip"
```

The [Linux AMD64 sample](github-evidence.md#linux-amd64-replay-sample) covers the same fixture commits for replay on a matching AMD64 runner.
