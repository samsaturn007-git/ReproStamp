# ReproStamp product plan

ReproStamp runs the same independently maintained browser tests against two Git commits on the operator's machine. A patch may come from any author. The dashboard, GitHub integration, and AI suggestions build on the verifier. The public demo presents reviewed evidence and a local replay guide. Operators run browser suites locally. GitHub Actions verifies reviewed receipt bundles when the owner publishes an evidence tag.

This plan and the numbered PRDs define the active build sequence. The original proposal and its checksums are available in Git history. [Original PRD pack](https://github.com/samsaturn007-git/ReproStamp/blob/b5176253337575320b4f2aad725f168fa0bb1d72/docs/reference/original_prd_pack/README.md)

## Shared implementation decisions

- **First user and target.** A developer or small team maintaining an approved Git repository. The first supported application profile is a React/TypeScript Vite app with npm, a committed lockfile, and independently maintained Playwright tests. Start with an owned checkout fixture, then run the same workflow on a second developer-owned repository.
- **Stack.** Python CLI and verification library, a pinned Playwright Linux runner image, FastAPI and Pydantic for the later API, PostgreSQL with Alembic for durable state, and a Next.js/TypeScript dashboard. Use one PostgreSQL-backed queue and SSE for live events. PostgreSQL supports `SKIP LOCKED` for queue-like consumers. [PostgreSQL SELECT documentation](https://www.postgresql.org/docs/current/sql-select.html)
- **Runner boundary.** Register repos and profiles explicitly. Resolve refs to immutable commit SHAs and export clean trees from Git. Give the app process separate disposable storage from the test harness. The app and harness communicate over loopback in an isolated network namespace. Keep the profile, tests, reporter, and result directory outside the app’s writable filesystem. Use a prewarmed dependency cache and block network access during testing. Give the workload resource limits, a deadline, and no runner credentials. The product is deployable on a developer-owned machine or VM for approved workloads. [Playwright Docker documentation](https://playwright.dev/docs/docker)
- **Verdict contract.** Keep execution state separate from verification verdict. Use `VERIFIED` when the expected baseline assertion reproduces, the same test passes on the candidate, and every required regression check passes. Use `FAILED` for a repeatable candidate assertion failure or new regression under comparable conditions. Use `INCONCLUSIVE` for missing required evidence, an unreproduced baseline, mixed outcomes, or a changed test environment. Use `POLICY_BLOCKED` for work outside the approved profile. Store case-level reasons and attempts even when there is no verdict.
- **Handoff format.** Give each numbered PRD its own Markdown file under `docs/prds/` when writing the pack to disk. Keep the shared decisions above in `docs/PRODUCT_PLAN.md`, link them from every PRD, and track exact commands, results, and open prerequisites in `docs/IMPLEMENTATION_STATUS.md`. Keep the archived `AGENTS.md` with the original reference files when extracting the pack.

## Roadmap

| PRD | Depends on |
| --- | --- |
| [PRD-01 — Run the first real verification](prds/PRD-01-verification-cli.md) | Nothing. This is the greenfield starting point. |
| [PRD-02 — Ship the browser matrix and Verification Receipt](prds/PRD-02-receipt-and-replay.md) | PRD-01. |
| [PRD-03 — Add the dashboard and durable run execution](prds/PRD-03-dashboard-and-durable-runs.md) | PRD-02. |
| [PRD-04 — Pilot with GitHub pull requests](prds/PRD-04-github-pilot.md) | PRD-03. |
| [PRD-05 — Suggest a bounded AI repair](prds/PRD-05-ai-repair-suggestions.md) | PRD-04. |
| [PRD-06 — Explain flakes and recurring failures](prds/PRD-06-flake-and-failure-analysis.md) | PRD-04. Can be built independently of PRD-05. |
| [PRD-07 — Review visual and accessibility changes](prds/PRD-07-visual-accessibility-review.md) | PRD-04. |
| [PRD-08 — Generate and validate an app starter](prds/PRD-08-verified-app-starter.md) | PRD-05. Optional extension that keeps the original prompt-to-app concept. |
| [PRD-09 — Extend app generation and measure it](prds/PRD-09-bounded-app-generation-and-evaluation.md) | PRD-08. |
| [PRD-10 — Compare workflow recovery](prds/PRD-10-workflow-recovery-comparison.md) | PRD-03. Optional platform research. |
| [PRD-11 — Prepare the hosted demo release](prds/PRD-11-hosted-demo-release-baseline.md) | PRD-09 and PRD-10. Runs the PRD-02 and PRD-03 release gates. |
| [PRD-12 — Run the verified release locally](prds/PRD-12-local-verifier-release.md) | PRD-11. |
| [PRD-13 — Publish a read-only checkout walkthrough](prds/PRD-13-public-checkout-demo.md) | PRD-12. |
| [PRD-14 — Verify the GitHub evidence walkthrough](prds/PRD-14-github-and-demo-launch.md) | PRD-13 and PRD-04. |

## Prior product research

| Reference | What it already does | ReproStamp’s product decision |
|---|---|---|
| GitHub Copilot and OpenHands | Copilot can work on repository changes and open PRs. OpenHands offers a modular agent SDK. | Make verification available to any patch author. Add a narrowly scoped AI suggestion workflow after the verifier ships. [GitHub Copilot cloud agent](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/cloud-agent/use-cloud-agent-on-github) · [OpenHands SDK](https://github.com/OpenHands/software-agent-sdk) |
| Playwright | Runs Chromium, Firefox, and WebKit, captures inspectable traces, and offers agents that can generate and heal tests. | Reuse Playwright and give the reviewer a side-by-side comparison using the same locked test. A patch that changes the acceptance criteria requires a new verification run with independently approved criteria. [Browsers](https://playwright.dev/docs/browsers) · [Trace Viewer](https://playwright.dev/docs/trace-viewer) · [Test agents](https://playwright.dev/docs/test-agents) |
| Chromatic and Currents | Chromatic tracks approved visual baselines. Currents surfaces flaky tests. | Add visual review and controlled flake replay as separate workflows. Show which commit, environment, and attempts explain the finding. [Chromatic baselines](https://www.chromatic.com/docs/branching-and-baselines/) · [Currents flaky tests](https://docs.currents.dev/dashboard/tests/flaky-tests) |
| BrowserStack and GitHub Checks | BrowserStack provides hosted browser and device testing. GitHub Checks publishes results against a commit SHA. | Run three local browser engines and publish a check for the exact tested PR commit. Give reviewers a clear stale-evidence state when a PR moves ahead. [BrowserStack Automate](https://www.browserstack.com/docs/automate/playwright/overview) · [GitHub Checks API](https://docs.github.com/en/rest/checks/runs) |

The differentiators to build and demonstrate are **a replayable Verification Receipt, an explanation when two runs can’t be compared, and a GitHub check tied to the exact tested commit**. Visual reviews and AI suggestions become more useful once those foundations are in place.

## Handoff

Give Codex the shared implementation decisions, **one numbered PRD**, and the current implementation status. Replace `PRD-01` with the next number only when its dependencies have passed.

> Implement only PRD-01. Inspect the current workspace and follow the shared ReproStamp decisions. Work through this PRD’s numbered steps in order, run the exit-gate checks, and record commands, actual results, and any blocked checks in `docs/IMPLEMENTATION_STATUS.md`. Stop at this PRD’s exit gate and report which criteria passed.

For the first portfolio demo, use **one real failed checkout trace, one verified patch, one runnable receipt replay, and one worker-recovery recording**. Use the observed results and their sample sizes in the README and resume.
