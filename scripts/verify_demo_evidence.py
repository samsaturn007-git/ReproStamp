"""Verify the approved public checkout receipts and emit their GitHub status targets."""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
# Use the verifier from this checkout even without an installed CLI.
sys.path.insert(0, str(ROOT / "src"))

from reprostamp.receipt import matrix, verify_bundle


DEMO = ROOT / "docs" / "demo"
BASE = "d3e8d0413daf4064085e7713206c3fa937d95b15"
FIX = "51a49a82f83c56b84547a01ba80d883abb5f0943"
INEFFECTIVE = "e054dde86ec8aea0f56d1f830d2863a43639981f"


def checked_bundle(filename: str, digest: str, candidate: str, platform: str, verdict: str) -> dict:
    bundle = verify_bundle(DEMO / filename)
    payload = bundle["payload"]
    expected = (digest, BASE, candidate, platform, verdict, "completed")
    observed = (bundle["payload_sha256"], payload["base_sha"], payload["head_sha"],
                payload["inputs"]["runner_platform"], payload["verdict"], payload["execution_state"])
    if observed != expected:
        raise ValueError(f"{filename} does not match the approved receipt identity or verdict.")
    if payload["plan"] != {
        "engines": ["chromium", "firefox", "webkit"],
        "case_ids": ["checkout.discount", "checkout.full-price"],
    } or len(payload["attempts"]) != 12:
        raise ValueError(f"{filename} is missing the complete checkout matrix.")
    for (_, case, side, _), result in matrix(payload).items():
        fails = case == "checkout.discount" and (side == "base" or verdict == "FAILED")
        expected_status = "assertion_failed" if fails else "passed"
        expected_assertion = {"id": "discounted_total", "actual": "$110.00", "expected": "$90.00"} if fails else None
        if (result["status"], result["assertion"]) != (expected_status, expected_assertion):
            raise ValueError(f"{filename} contains an unexpected checkout assertion outcome.")
    return payload


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--summary", action="store_true", help="Print a human-readable offline check.")
    args = parser.parse_args()
    fixed = checked_bundle(
        "checkout-receipt.zip", "e18f6d5d668ca9a392b66500a9cb32f4d22493e20f2d7a4a7964c38dfd089bf5",
        FIX, "linux/arm64", "VERIFIED",
    )
    ineffective = checked_bundle(
        "checkout-ineffective.zip", "e9cc10423bb38ca11ea5e759c1efce949562ef3184262ff8e29b556ce369fdf5",
        INEFFECTIVE, "linux/arm64", "FAILED",
    )
    amd64 = checked_bundle(
        "checkout-amd64.zip", "f02d1019b4128d56b1f1a3c3ab263d08e3fd38511b43999a378408cbc14f5994",
        FIX, "linux/amd64", "VERIFIED",
    )
    if args.summary:
        print("All three receipt integrity checks passed. Recorded browser results:")
        for payload in (fixed, amd64, ineffective):
            outcomes = [case["status"] for case in matrix(payload).values()]
            print(f"{payload['inputs']['runner_platform']}  {payload['head_sha'][:12]}  "
                  f"{len(payload['attempts'])} attempts {payload['execution_state']}  "
                  f"{outcomes.count('assertion_failed')} failed assertions  {outcomes.count('passed')} passed  "
                  f"verdict {payload['verdict']}")
        print("The base fails the promo test. Only the known fix passes it on every browser.")
        return
    print(json.dumps([
        {"sha": ineffective["head_sha"], "state": "failure", "anchor": "ineffective-candidate",
         "description": "Verified receipt integrity. Recorded verdict FAILED."},
        {"sha": fixed["head_sha"], "state": "success", "anchor": "known-fix",
         "description": "Verified receipt integrity. Recorded verdict VERIFIED."},
    ]))


if __name__ == "__main__":
    main()
