#!/usr/bin/env bash
# Run only the bundled checkout fixture with its independent owner profile.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

if ! docker info >/dev/null 2>&1; then
  echo "Start a local Docker engine for Linux containers and check 'docker info', then retry." >&2
  echo "To inspect recorded results without Docker, run python3 scripts/verify_demo_evidence.py --summary" >&2
  exit 1
fi

./scripts/setup.sh --all-browsers
.venv/bin/python scripts/prepare-checkout.py
mkdir -p .reprostamp/results
out="$(mktemp -d .reprostamp/results/checkout-XXXXXXXX)/run"
echo "Writing comparison to $out"
status=0
.venv/bin/reprostamp compare \
  --repo .reprostamp/checkout/repo \
  --base checkout-base --head checkout-fixed \
  --profile profiles/checkout.json --out "$out" || status=$?
if [[ -f "$out/receipt.zip" ]]; then
  .venv/bin/reprostamp verify "$out/receipt.zip"
  printf 'Read %s/receipt.md\nShare %s/receipt.zip\n' "$out" "$out"
elif [[ $status == 0 ]]; then
  echo "Comparison returned success without a receipt." >&2
  exit 2
fi
exit "$status"
