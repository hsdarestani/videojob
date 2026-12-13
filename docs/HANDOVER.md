# Engineering handover

Use PR 1 on branch feat/recruitment-platform. Fetch the branch and inspect its tip, the latest workflow conclusions and the staging current marker before making changes. Do not initialize a new project or overwrite the deployed database. The source of scope is v0.1 and the 128-row traceability matrix. Status counts are reproducible with python ops/verify_scope.py.

## State as of 13 December 2026

- Staging URL https://videojob.smarbiz.sbs/ with synthetic accounts only. See README for the two-sided walkthrough. All release actions are confined to VideoJob. The BeOnMeet ops/videojob-readonly-20261213 branch holds the branch-specific read-only inventory and subsequent staging automation files. Do not merge these host-specific workflows into the application or replay the first installation. Follow RUNBOOK.md before further deployment. No grant to deploy another service.
- First release ba46b6a with migrations 0001 and 0002. Second release ab1eb2d with additive migration 0003 adds invitations, shift reservations, message templates and tickets. Deployment workflow 49088533132 passed readiness. Recheck the current marker before promotion. The web and native CI jobs ran in 49088514153. See RELEASE.md for evidence and outstanding acceptance gaps.
- 23 IDs have development implementations, 53 have partial paths, 52 remain open. No ID has final cross-platform acceptance. Scope is unchanged. Current tests include 18 backend scenarios, six gesture cases, a real Redis/Celery quarantine path, Chromium with axe, and a separate staging scenario. OpenAPI generation is strict. Review generic schemas against payloads before generating client SDKs.
- Smarbiz-Backup PR 3 is a recovery allowlist change only. No recurring remote backup, message to operators or delivery to any channel was enabled. The local and staging recovery exercises were disposable. The age recipient, destination, credentials, timers, remote receipts and full media restore need separate validation.
- Publisher configuration is in ops/publisher.json for internal debug Android and iOS simulator builds. No Publisher project, permanent identifier, signing job, release or store submission. Native login requires a controlled backend with registration enabled. Do not point it at the synthetic paired-session sandbox and claim end-to-end mobile acceptance.

## Next dependency order

1. Stabilize the first slice. Test actual device playback and gestures, anonymous sessions and consent, stale websocket access after logout, large inbox paging, both themes, keyboard-only navigation, captions and complete translations. Split the main Next page by product area. Confirm list-to-feed selection and interview time handling after timezone and daylight-saving transitions.
2. Complete verified identity, email recovery and social login, proof of authority review, revocable location grants and protection for minors. Scope pending product decisions in ROADMAP.md. Do not expose registration or public file ingestion until safeguards pass.
3. Move scanning and encoding into separate workers with least privilege, add bounded upload transport and private object storage, audit redaction, implement approved CV variants and restore media alongside PostgreSQL. Exercise real clamd, corrupted inputs, decoder resource exhaustion and scan outages.
4. Implement remaining discovery signals, maps, accessible candidate swipe, saved folders, notifications, interview conflict handling, review eligibility, approved ATS transition and export policy and a durable outbox. Test simultaneous requests and shift capacity in PostgreSQL.
5. Wire provider contracts only after contracts, processors, product limits and DACH review. Continue the remaining workstreams in ROADMAP.md. Never let a model reject an applicant. Complete the matrix with precise automated test references, actual signed-device verification, restore receipts and operational signoff before launch.

## Continuation 1 · consent, messaging and scheduling

Recovered d4cd07f from PR 1. Status-04 confirmed ab1eb2d live, see RELEASE.md. The inbox now owns its subscription, fetches 25 applications plus a lookahead by decreasing ID and discards stale responses. Websocket invalidations recheck the original Django session before delivery. Withdrawal hides candidate chat from recruiters. Anonymous profiles require explicit share_identity for identifying submissions. Use both updated clients together. Mobile questions still require web. The interview guard checks identical candidate start times only. Durations, rescheduling and recruiter availability remain unresolved.

Next implement feed selection stability across refresh, touch and keyboard parity, usable playback controls, bilingual empty states and reduced-motion behavior. Run full CI before a protected staging promotion. Do not mark any feature accepted from unit checks. No schema changes.

## Continuation 2 · discovery APIs and PostgreSQL test isolation

e35406e passed mobile but failed the PostgreSQL socket test. Channels closes old connections outside requests, so the socket test now uses committed fixtures via TransactionTestCase. A two-thread PostgreSQL reservation race checks slot capacity. Confirm both in CI before deployment. No schema changes. The jobs endpoint now supports job and saved folder parameters under existing eligibility checks. Next wire candidate share, folders, scroll and next-clip controls in the web client. Counts are 25 built, 52 partial, 51 open, zero launch accepted.

## Continuation 3 · web discovery

Previous commit 9851f2e cleared PostgreSQL and mobile CI. New web work preserves selection by ID, limits warm playback to one following clip, adds save folders, deep links, keyboard controls, pointer cancellation, confirmation focus and responsive UI. 27 built, 50 partial, 51 open, zero fully accepted. Only the exact CI-passing SHA may be staged after fresh checks. Next verify timed playback, blocked registration and paired matching on that deployment. Then implement verified identity and recovery in a gated environment, plus candidate discovery controls in the recruiter dashboard.

## Continuation 4 · restricted identity

Branch includes restricted email registration and recovery. No database changes. 28 built, 49 partial, 51 open, zero launch accepted. Only ead70f8 is targeted by [stage-05](https://github.com/hsdarestani/beonmeet/actions/runs/49091670572). Check its final result and actual markers. Newer identity work is excluded from that promotion. Never connect public staging to email. Next check full CI including ops/test-mail.sh, then add a recruiter candidate deck with equivalent keyboard controls and revocation tests. External identity providers need approved client registrations, redirect origins, processor review and controlled recipients. No change to phases 6–12 decisions.

## Continuation 5 · employer and candidate discovery

Last confirmed live revision ead70f8 with rollback ab1eb2d. See RELEASE.md. Identity verification 960def3 cleared CI. Employer work adds company analytics, invitation confirmation, a keyboard and swipe deck, owner-only culture and benefits changes. No new migrations. All 128 IDs and titles exactly matched the attached v0.1. Totals 30 built, 49 partial, 49 open, zero cross-platform accepted.

Next check stage-06 on the existing ops branch for the exact release and its live warm-playback and recruiter results. If absent or failed, check actual markers before further promotion. Next engineering work is youth and grant enforcement, approved document lifecycle and bounded media processing. Real uploads, public registration, external email, social providers and release signing remain off. Smarbiz-Backup PR 3 is open with no approved recipient, retention or destination. Publisher source 9ba73e6 supports custom build commands, but no VideoJob signing or app record is verified.
