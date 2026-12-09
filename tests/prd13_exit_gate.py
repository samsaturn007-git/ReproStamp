"""Check that the public checkout walkthrough matches its reviewed receipt."""

import re
from pathlib import Path
from zipfile import ZipFile

from reprostamp.receipt import verify_bundle


DEMO = Path(__file__).resolve().parents[1] / "docs" / "demo"
LABELS = {"chromium": "Chromium", "firefox": "Firefox", "webkit": "WebKit"}
OUTCOMES = {"assertion_failed": "Failed", "passed": "Passed"}
PUBLIC_ZIP = (
    "https://raw.githubusercontent.com/samsaturn007-git/ReproStamp/"
    "f318f09789796f00893a03bdad4b31dcb3ca6fa9/docs/demo/checkout-receipt.zip"
)


def main():
    markdown = (DEMO / "README.md").read_text(encoding="utf-8")
    bundle = DEMO / "checkout-receipt.zip"
    receipt = verify_bundle(bundle)
    payload = receipt["payload"]
    assert payload["execution_state"] == "completed" and payload["verdict"] == "VERIFIED"
    assert "**Execution state** Completed" in markdown and "**Verification verdict** `VERIFIED`" in markdown
    for value in (payload["run_id"], payload["base_sha"], payload["head_sha"], receipt["payload_sha256"],
                  payload["inputs"]["runner_platform"]):
        assert f"`{value}`" in markdown
    assert len(payload["attempts"]) == 12 and all(attempt["status"] == "completed" for attempt in payload["attempts"])
    assert payload["plan"] == {"engines": list(LABELS), "case_ids": ["checkout.discount", "checkout.full-price"]}

    for engine, label in LABELS.items():
        attempts = [attempt for attempt in payload["attempts"] if attempt["engine"] == engine]
        builds = {attempt["browser_build"]["version"] for attempt in attempts}
        assert len(builds) == 1 and len(attempts) == 4
        heading = f"### {label} `{builds.pop()}`"
        section = markdown.split(heading, 1)[1].split("\n#", 1)[0]
        expected = []
        for attempt in attempts:
            side = "Base" if attempt["side"] == "base" else "Fix"
            cases = {case["case_id"]: case for case in attempt["cases"]}
            expected.append((f"{side} {attempt['number']}", OUTCOMES[cases["checkout.discount"]["status"]],
                             OUTCOMES[cases["checkout.full-price"]["status"]]))
        assert re.findall(r"^\| ((?:Base|Fix) \d) \| (\w+) \| (\w+) \|$", section, re.M) == expected

    baseline = payload["attempts"][0]["cases"][0]
    assert baseline["assertion"] == {"id": "discounted_total", "actual": "$110.00", "expected": "$90.00"}
    assert "With `SAVE10`, the baseline charged **$110.00** and the fix charged **$90.00**." in markdown
    assert "Without a promo, both charged **$100.00**." in markdown
    assert baseline["artifacts"]["trace"] in markdown
    with ZipFile(bundle) as archive:
        assert archive.read(baseline["artifacts"]["screenshot"]) == (DEMO / "checkout-baseline.png").read_bytes()
    assert re.findall(r"!?\[[^\]]+\]\(([^)]+)\)", markdown) == [
        PUBLIC_ZIP, "github-evidence.md", "checkout-baseline.png", "github-evidence.md#linux-amd64-replay-sample",
    ]
    print("PASS all 12 displayed attempts, identities, browser builds, and evidence match the verified receipt.")


if __name__ == "__main__":
    main()
