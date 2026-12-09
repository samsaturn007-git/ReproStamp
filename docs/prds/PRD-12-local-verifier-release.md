# PRD-12 — Run the verified release locally

[Shared implementation decisions](../PRODUCT_PLAN.md) · [Implementation status](../IMPLEMENTATION_STATUS.md)

**Depends on** [PRD-11](PRD-11-hosted-demo-release-baseline.md).

**User outcome.** An operator can start the tested release on their own machine, sign in to the private dashboard, and download a receipt for the approved checkout comparison.

**Prerequisites.** A local machine running Git, Python, Node.js, and Docker with Linux containers and Compose. Use one worker and the pinned runner image.

1. Prepare the tagged checkout at its verified SHA. Build the production Next.js dashboard and install the packaged control plane. Give the operator one command to start and stop the API, dashboard, PostgreSQL, and worker. Bind the dashboard, API, and database to loopback and use the existing owner sign-in.
2. Provision the approved checkout and shipping fixtures, independent harnesses, pinned runner image, and offline dependency caches. Use the registered checkout commits for the exit gate and keep the runner boundary.
3. Check service readiness and retain local evidence across restarts. Document where to inspect queue status, disk space, and evidence retention. Provide a backup command that captures the database and matching run files together and document restore.
4. Run the checkout comparison through the production dashboard. Verify live timeline reconnect, owner access, and anonymous denial of run operations and evidence.

**Exit gate.** The local owner dashboard completes all 12 checkout attempts with the expected `VERIFIED` verdict. The receipt verifies offline. A planned restart retains the timeline and receipt, a client reconnect resumes the event stream, and anonymous requests cannot access owner functions. A backup captures the matching database and evidence. The restore rehearsal is part of PRD-14.
