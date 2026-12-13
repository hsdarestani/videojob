# Engineering handover

Use PR 1 on branch feat/recruitment-platform. Fetch the branch and inspect its tip, the latest workflow conclusions and the staging current marker before making changes. Do not initialize a new project or overwrite the deployed database. The source of scope is v0.1 and the 128-row traceability matrix. Status counts are reproducible with python ops/verify_scope.py.

## Stage 06 · 13 December 2026

Confirmed 8fb2eb810b44eebdf32a1735a8ef278bc2e3456e live and ead70f8253c21ff713d247941f893b7e7b44c29d as rollback in run 49092650223. Three live scenarios passed. See RELEASE.md. Migrations through 0003. Baseline 30 built, 49 partial, 49 open, zero cross-platform accepted. No later media or revocation commit was present on PR 1 at recovery.

Continue through the existing BeOnMeet ops/videojob-readonly-20261213 branch only. Preserve the deployment lock and check current, previous, capacity, migration rehearsal and exact-SHA CI before changing staging. Keep uploads, real accounts, outbound mail and admin disabled publicly. No live backup destination or signing authority confirmed. Follow RUNBOOK.md and leave phases 6–12 open.

## Recovery · 5099397
30 built, 69 partial, 29 open, zero cross-platform accepted. Run 49094346159 passed. Locally 57 passed and one PostgreSQL-only skip. Rehearsed the 0003 → 0006 + 0005 → 0007 → 0008 upgrade on SQLite with a legacy message, including prior app read/write on the upgraded schema. Only new tables and nullable columns. CI now repeats this in separate PostgreSQL database vj_upgrade. Next integrate the web and mobile clients and check the new branch CI before stage-07. Last verified stage remains 8fb2eb8.

## Integrated clients · migrations through 0011
31 built, 76 partial, 21 open, zero cross-platform accepted. Local production web build, isolated mailbox and CV approval browser journey passed. SQLite suite at ee40b80 had 68 passes and one skip. Four billing cases subsequently passed. Mobile TypeScript and 16 domain tests passed. Next check full CI including upgrade, browser and mobile, then stage-07 with current 8fb2eb8 and prior ead70f8. Do not enable external delivery or uploads. Publisher debug and simulator builds require separate evidence.

## Stage-07 candidate
31 built, 76 partial, 21 open. Zero final cross-platform acceptances. Local Chromium passed all three sandbox journeys with generated HLS at dea6bd4. Team fixture now completes the required profile and the isolated team test passed. Staff advisory simulation passed. Both mobile Expo exports succeeded. Publisher internal QA run 49098539150 targets d010278 (unchanged mobile tree). Next verify the push CI for this commit and protected stage-07, then record live results and inspect the separate disposable restore run. Staging last verified on 8fb2eb8.
