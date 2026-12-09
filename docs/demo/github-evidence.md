# GitHub checkout evidence

The public fixture pull requests point to the exact candidates tested in the receipts. The **ReproStamp / checkout receipt** status links here after the owner-triggered GitHub workflow verifies the published ZIP. Browser comparisons run separately from status publication.

## Known fix

The candidate returned the expected $90.00 with `SAVE10` and retained the $100.00 full-price total. All 12 attempts completed and the run recorded `VERIFIED`. Its GitHub status is **success**.

- [Open the fix pull request](https://github.com/samsaturn007-git/ReproStamp/pull/2)
- [Inspect candidate commit `51a49a82f83c56b84547a01ba80d883abb5f0943`](https://github.com/samsaturn007-git/ReproStamp/commit/51a49a82f83c56b84547a01ba80d883abb5f0943)
- [Download the reviewed Linux ARM64 receipt](https://raw.githubusercontent.com/samsaturn007-git/ReproStamp/f318f09789796f00893a03bdad4b31dcb3ca6fa9/docs/demo/checkout-receipt.zip)
- **Receipt payload SHA-256** `e18f6d5d668ca9a392b66500a9cb32f4d22493e20f2d7a4a7964c38dfd089bf5`

## Ineffective candidate

The candidate still charged $110.00 after applying `SAVE10` on every browser. All 12 attempts completed and the run recorded `FAILED`. Its GitHub status is **failure**. The receipt still passes integrity verification.

- [Open the ineffective pull request](https://github.com/samsaturn007-git/ReproStamp/pull/1)
- [Inspect candidate commit `e054dde86ec8aea0f56d1f830d2863a43639981f`](https://github.com/samsaturn007-git/ReproStamp/commit/e054dde86ec8aea0f56d1f830d2863a43639981f)
- [Download the ineffective candidate receipt](https://raw.githubusercontent.com/samsaturn007-git/ReproStamp/refs/tags/prd14-checkout-evidence-v1/docs/demo/checkout-ineffective.zip)
- **Receipt payload SHA-256** `e9cc10423bb38ca11ea5e759c1efce949562ef3184262ff8e29b556ce369fdf5`

## Linux AMD64 replay sample

The Linux AMD64 sample covers the same baseline and fix as the published Linux ARM64 walkthrough. Its 12 attempts completed with verdict `VERIFIED`. Use the same local replay instructions with this ZIP and a Docker engine running Linux AMD64 containers.

- [Download the reviewed Linux AMD64 receipt](https://raw.githubusercontent.com/samsaturn007-git/ReproStamp/refs/tags/prd14-checkout-evidence-v1/docs/demo/checkout-amd64.zip)
- **Receipt payload SHA-256** `f02d1019b4128d56b1f1a3c3ab263d08e3fd38511b43999a378408cbc14f5994`
- [Read the checkout walkthrough and replay commands](README.md#verify-offline-and-replay-locally)

## Select a published sample

Use a commit permalink for the public walkthrough and its reviewed ZIP. Before publishing a replacement, check its exact baseline, candidate, verdict, and payload digest and review the included evidence. The repository owner publishes a new `prd14-checkout-evidence-v*` tag on the review commit to trigger the offline verification workflow. Confirm both fixture commit statuses link to the new evidence page before sharing it.

To roll back the public walkthrough, share the previous immutable walkthrough and receipt URLs. Keep the published tags so existing fixture statuses continue to resolve to the evidence for the commit they describe.
