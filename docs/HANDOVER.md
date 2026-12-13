# Engineering handover

Use PR 1 on branch feat/recruitment-platform. Fetch the branch and inspect its tip, the latest workflow conclusions and the staging current marker before making changes. Do not initialize a new project or overwrite the deployed database. The source of scope is v0.1 and the 128-row traceability matrix. Status counts are reproducible with python ops/verify_scope.py.

## Stage 06 · 13 December 2026

Confirmed 8fb2eb810b44eebdf32a1735a8ef278bc2e3456e live and ead70f8253c21ff713d247941f893b7e7b44c29d as rollback in run 49092650223. Three live scenarios passed. See RELEASE.md. Migrations through 0003. Baseline 30 built, 49 partial, 49 open, zero cross-platform accepted. No later media or revocation commit was present on PR 1 at recovery.

Continue through the existing BeOnMeet ops/videojob-readonly-20261213 branch only. Preserve the deployment lock and check current, previous, capacity, migration rehearsal and exact-SHA CI before changing staging. Keep uploads, real accounts, outbound mail and admin disabled publicly. No live backup destination or signing authority confirmed. Follow RUNBOOK.md and leave phases 6–12 open.
