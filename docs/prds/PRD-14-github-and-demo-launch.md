# PRD-14 — Verify the GitHub evidence walkthrough

[Shared implementation decisions](../PRODUCT_PLAN.md) · [Implementation status](../IMPLEMENTATION_STATUS.md)

**Depends on** [PRD-13](PRD-13-public-checkout-demo.md) and PRD-04.

**User outcome.** Anyone with the demo URL can follow a real verification from an approved GitHub pull request to the browser evidence and its downloadable receipt.

**Prerequisites.** An owner-approved GitHub demo fixture, permission to run Actions for trusted revisions, and authorization to publish the selected PR and evidence.

1. Use an owner-triggered GitHub Actions workflow with the approved fixture and fixed runner inputs. Record the immutable tested SHA and publish reviewed evidence from a trusted revision.
2. Exercise the ineffective candidate and known fix. Record the failed and successful GitHub results and link each check to reviewed evidence for its exact tested SHA. Link the approved example in the static walkthrough and test the links from a signed-out browser.
3. Rehearse a worker restart in the local owner stack. Verify lease recovery, one accepted receipt, and container cleanup. Restore a matching database and evidence backup into a separate local instance and open and verify a restored receipt.
4. Rehearse the walkthrough on desktop and mobile. On a separate checkout with a matching Linux AMD64 runner, replay the published fixture receipt and compare outcomes. Record public links, verification commands, timings, and recovery logs in implementation status. Document how the operator selects or rolls back a published sample.

**Exit gate.** A signed-out visitor can inspect all 12 attempts, download a verified receipt, and follow the GitHub example to evidence for the exact tested SHA. Independent replay agrees on the assertion outcomes. Local worker recovery, backup restore, and access boundaries pass. Every public link works from a signed-out session.
