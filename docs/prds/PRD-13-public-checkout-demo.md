# PRD-13 — Publish a read-only checkout walkthrough

[Shared implementation decisions](../PRODUCT_PLAN.md) · [Implementation status](../IMPLEMENTATION_STATUS.md)

**Depends on** [PRD-12](PRD-12-local-verifier-release.md).

**User outcome.** A visitor opens the demo without an account, inspects a real three-browser comparison, verifies its receipt offline, and can replay it on their own machine.

1. Publish a static walkthrough in the public repository with a reviewed fixture run. Show the base charge of $110 with `SAVE10`, the candidate charge of $90, and the unchanged $100 checkout without a promo. Include the tested SHAs, actual browser builds, and all 12 attempts. Keep execution state, assertion outcomes, and verification verdict visible as distinct fields.
2. Link the exact sample receipt ZIP beside its run details and payload SHA-256. Review the included trace, screenshots, and logs before publishing and retain the sample independently of owner-run expiry.
3. Document offline verification and local replay for the same fixture and matching runner platform. Use the owner dashboard or CLI to perform new comparisons on the operator's machine.
4. Check the walkthrough on desktop, mobile, and by keyboard from a signed-out browser. The public walkthrough serves reviewed files from the repository. Owner sign-in, submission, and evidence stay on loopback.

**Exit gate.** A signed-out browser can inspect all 12 attempts and download the reviewed ZIP. Offline verification succeeds, and the receipt matches the displayed SHAs, browser builds, assertion outcomes, and verdict. The local replay instructions work with matching inputs and the walkthrough contains only approved evidence links.
