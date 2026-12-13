# Release evidence · 13 December 2026

This log distinguishes actual execution from the intended launch scope.

| Evidence | Observation |
|---|---|
| [Read-only inventory](https://github.com/hsdarestani/beonmeet/actions/runs/49085218326) | Seven cores, 3.4% sampled CPU, 24,032 MiB RAM, 14,836 MiB available, 1,004 of 2,047 MiB swap free, 81 GiB available on 117 GiB root. Ten-second sample about 25 KiB/s each direction, 0/130 KiB/s disk read/write, zero measured I/O wait. No kernel OOM kill reported for preceding 24 hours. |
| [Historical check](https://github.com/hsdarestani/beonmeet/actions/runs/49085337890) | 48 same-day sar samples, 93.33–94.11% CPU idle and at least 15,413,448 KiB available RAM. Host uses Docker Compose, cgroup v2 and nginx. No matching DNS record or route existed at preflight. Backup timer and age binary were absent. |
| [Initial staging CI](https://github.com/hsdarestani/videojob/actions/runs/49087014774) | Both verification jobs passed on ba46b6a. |
| [Initial deployment](https://github.com/hsdarestani/beonmeet/actions/runs/49087345256) | Corrected tmpfs options after the initial Compose mount error. Five isolated services running with only loopback bindings. |
| [HTTPS](https://github.com/hsdarestani/beonmeet/actions/runs/49087685009) | Dedicated DNS record, webroot certificate, reverse proxy, session cleanup. |
| [Post-HTTPS inventory](https://github.com/hsdarestani/beonmeet/actions/runs/49087799384) | 14,735 MiB available RAM, 79 GiB free disk. API 85.28, DB 29.04, Redis 3.59, web 44.09, worker 76.07 MiB. BeOnMeet controller healthy, five healthy workers, no pending deliveries. Running containers by project remained 12/3/8/1/1/1 for BeOnMeet, Rishe, CamCam, OrdersVesta, OrdersCutella and BebinKarato. No unhealthy flags in those groups. Research systemd service active. External research root returned 403 during a prior check. No functional certification of unrelated products. |
| [External acceptance](https://github.com/hsdarestani/videojob/actions/runs/49087761161) | HTTPS readiness, timed HLS playback, synthetic application, role change and recruiter match. |
| [Recovery verification](https://github.com/hsdarestani/beonmeet/actions/runs/49088244717) | Authenticated encryption round trip and isolated PostgreSQL restore with three original job rows and three ready media references. Temporary networkless restore instance removed by the workflow. No external delivery. |
| [Recovery CLI CI](https://github.com/hsdarestani/Smarbiz-Backup/actions/runs/49087160595) | Existing isolated recovery test suite succeeded on the branch that adds the VideoJob staging target. |
| [Blocked intermediate release](https://github.com/hsdarestani/videojob/actions/runs/49088286381) | Duplicate OpenAPI country enum naming failed strict schema validation. CI gate prevented promotion. Corrected in ab1eb2d. |

## QA boundaries

The automated path covers real persistence in PostgreSQL, separate sessions, responsive Chromium, a targeted axe scan, fixed query count, device token revocation, per-company access, candidate privacy, search exclusions, withdrawal, interview acceptance, synthetic encoding, worker quarantine, candidate requests and shift boundaries. Successful native JavaScript export and gesture unit tests do not establish device performance, transport behavior or store readiness.

Remaining tests include actual mobile hardware and assistive technology, live scanner and malicious payload quarantine, native permission flow, real simultaneous booking stress, full DACH timezone matrix, websocket delivery and revocation under load, full media restoration and approval of every launch criterion. All 128 IDs remain in scope.

## Second staging deployment

[Verification on ab1eb2d](https://github.com/hsdarestani/videojob/actions/runs/49088514153) passed backend, web and mobile jobs including strict OpenAPI generation. [Rollout 49088533132](https://github.com/hsdarestani/beonmeet/actions/runs/49088533132) applied jobs.0003 successfully. Initial memory snapshot across five containers was about 233 MiB. The branch also contains an external staging scenario that checks inter-session isolation, redacted requests and ATS access. Check the latest staging-health workflow for its result. No production or app store release.

[Post-deployment checks](https://github.com/hsdarestani/beonmeet/actions/runs/49088915555) confirmed current and previous revision markers, migration completion, Celery pong, HSTS and the blocked public admin endpoint. The host retained 14,732 MiB available RAM and 78 GiB free disk. VideoJob containers used about 235 MiB collectively in this sample. Existing container counts and research-service state were unchanged. [Monitor installation](https://github.com/hsdarestani/beonmeet/actions/runs/49088663267) confirmed a healthy local check and a journal entry. No remote paging confirmation.

On the first external rerun of both scenarios, anonymous matching and tenant isolation passed. A separate application scenario timed out after five seconds waiting for the employer dashboard. The test now checks the actual role-switch POST response before waiting for the new page and records elapsed time. There is no launch latency signoff.

## Continuation 1 · 13 December 2026

Recovered d4cd07f. Push 49089068761, PR 49089071566 and staging 49089068768 all succeeded. [Status-04](https://github.com/hsdarestani/beonmeet/actions/runs/49090632108) checked ab1eb2d / previous ba46b6a, all three migrations applied, both HTTP 200, worker pong, no restarts or OOM. Load 0.32, RAM available 14,228 MiB, swap free 1,004 MiB, disk free 78 GiB. Five containers totaled 252.9 MiB. Controller OK, no queued deliveries or unhealthy flags in 12/3/8/1/1/1, research active. Manual staging Chromium opened the third job from search. German controls included untranslated labels.

Local candidate for review ran 22 Django tests on SQLite, migration drift and strict schema checks, Next production build, separate employer and candidate Chromium flow with axe, three DACH clock-change tests and seven native JS tests with TypeScript. No device or staging acceptance of these changes yet.

[CI 49091042856](https://github.com/hsdarestani/videojob/actions/runs/49091042856) stopped on a closed test database connection in the socket scenario. No promotion. After switching that test to a real transaction boundary and adding discovery coverage, 25 tests passed locally and one PostgreSQL concurrency case was skipped on SQLite. Strict schema passed. Await PostgreSQL CI for this revision.

[Verification 49091308036](https://github.com/hsdarestani/videojob/actions/runs/49091308036) on 9851f2e passed both jobs, including 26 PostgreSQL tests, worker exercise and mobile export. Subsequent discovery changes passed a production web build and five local Playwright tests (two live tests skipped). Reviewed synthetic 390×844, 320×640, 1350×880 captures. Removed duplicate job title and increased bottom navigation clearance. The staging workflow uses the visible video to permit a paused preloader. Workflow runs before promotion still inspect the previous revision.

[ead70f8 push](https://github.com/hsdarestani/videojob/actions/runs/49091626949) and [PR](https://github.com/hsdarestani/videojob/actions/runs/49091631347) both passed. The pre-promotion staging check 49091626978 passed against the earlier build. Subsequent restricted identity work passed 27 Django cases locally with one PostgreSQL-only skip, strict schema, production web build, five regular Playwright checks and a separate isolated browser mailbox test. Delivery used local files exclusively. No SMTP provider, device, Apple or Google acceptance.

## Protected staging promotion · ead70f8

[BeOnMeet stage-05, 49091670572](https://github.com/hsdarestani/beonmeet/actions/runs/49091670572) succeeded. Runner prebuilt the images and required green CI on the exact commit before host operations. Markers changed from ab1eb2d / ba46b6a to ead70f8 / ab1eb2d. Migrations 0001–0003 remained applied. No DDL. Both probes, worker pong, cleanup and monitoring entries, HSTS and the blocked public admin check passed.

| Sample | Load 1 min | Available RAM MiB | Free swap MiB | Disk GiB free | Combined five containers MiB |
|---|---:|---:|---:|---:|---:|
| Before | 0.92 | 14,763 | 1,004 | 78 | 263.3 |
| After | 0.79 | 14,588 | 1,004 | 77 | 242.0 |

Controller OK, reported worker pools 5/5, zero queued or active deliveries. Monitored groups stayed 12/3/8/1/1/1 with zero unhealthy flags and research active. Both live Chromium journeys passed in 18.9 seconds. Dashboard switch observations 842 and 824 ms. Manual live desktop interaction confirmed playback, an upward drag from Motion Designer to Product Designer, right drag to the correct confirmation, removal of identifying fields in anonymous mode and Escape restoring playback. No physical device or production approval.

[Restricted identity CI 49092114917](https://github.com/hsdarestani/videojob/actions/runs/49092114917) on 960def3 passed all 28 backend tests, the isolated mailbox browser test, five regular Playwright cases and mobile verification.

Continuation 5 locally passed 29 Django tests with one PostgreSQL-only skip, strict schema, production web build, six regular Playwright cases and a separate production sandbox build on isolated SQLite with three generated clips. web/tests/release.spec.ts verified registration disabled, playing and paused buffered videos, next playback, saved folder and anonymous recruiter invitation. Reviewed a 1240×920 employer screenshot. The live test requires explicit VJ_LIVE_CHECK=1. VJ_QA_LOOPBACK=1 restricts this release test to a local synthetic sandbox.

## Stage 06 · 13 December 2026

[Both CI jobs](https://github.com/hsdarestani/videojob/actions/runs/49092628196) passed on 8fb2eb810b44eebdf32a1735a8ef278bc2e3456e. [Stage-06](https://github.com/hsdarestani/beonmeet/actions/runs/49092650223) verified that current revision and previous ead70f8253c21ff713d247941f893b7e7b44c29d. Jobs migrations 0001–0003 applied. Three live Chromium scenarios passed in 32.5 seconds, including the registration guard, buffered playback, folder and recruiter flow. The post-check measured 14,924 MiB available RAM, 75 GiB free disk and 235.53 MiB across five containers. Both worker pools reported five healthy workers with no active or pending deliveries. These are point samples.

## Stage 07 · confirmed baseline

* [CI 49098644913](https://github.com/hsdarestani/videojob/actions/runs/49098644913) passed on c9097438a94fb65f7c5dab8e782b6f0b22bf2efc. 71 backend tests, 12 browser tests and mobile CI passed.
* [Stage 07](https://github.com/hsdarestani/beonmeet/actions/runs/49098695281) deployed that revision through migration 0011. Three staging scenarios passed. Historical sample showed about 15.2 GiB available RAM, 243 MiB combined VideoJob memory, 74 GiB available disk and healthy BeOnMeet workers.
* [Publisher 49098539150](https://github.com/hsdarestani/publisher/actions/runs/49098539150) built the d010278 mobile tree unchanged at c9097438. Android debug APK/AAB and iOS simulator app only. Device acceptance, release identifiers and signing remain outstanding.
* [Disposable restore 49098639614](https://github.com/hsdarestani/videojob/actions/runs/49098639614) passed with encrypted database and media. Recurring off-site delivery awaits approved recipient, retention and destination.

## Stage 08 · confirmed baseline

* [CI](https://github.com/hsdarestani/videojob/actions/runs/49113975540) on 13b132855fc47c4f90a08e4cbc1831978be55a1d. Baseline reported 100 backend and 12 browser tests plus mobile CI.
* [Staging job](https://github.com/hsdarestani/beonmeet/actions/runs/49114026945/job/151080098495) recorded current 13b132855fc47c4f90a08e4cbc1831978be55a1d and previous c9097438a94fb65f7c5dab8e782b6f0b22bf2efc. jobs.0021_production applied and checked. Three live Chromium scenarios passed in 32.9 seconds including anonymous request acceptance, redacted export and cross-sandbox denial.
* [Publisher](https://github.com/hsdarestani/publisher/actions/runs/49113995442) passed both internal build jobs. No device interaction inferred. On Publisher commit 1fa8ac5, runs 49113993181, 49113994125 and 49113992239 failed with zero jobs. Each unrelated workflow declares a main-only push filter for its own path. No execution of an unrelated job was observed. No job log exists to identify the validation cause. Keep VideoJob pinned to its dedicated branch, workflow path, source SHA and read-only permissions. Do not retry those other runs.

## Batch 10 release candidate (not promoted yet)

[Exact baseline CI 49126425482](https://github.com/hsdarestani/videojob/actions/runs/49126425482) and 49126430550 passed on 55ab0a4, including upgrade from Stage 08 to migration 0024. New integration commit requires its own CI before protected staging promotion. Production remains blocked on the remaining traceability rows, physical iOS/Android acceptance, real providers, approved prices/terms, office permissions, recurring off-site recovery evidence and final acceptance. The public admin route must remain blocked.

## Stage 12 and native production preparation

Stage 11 deployed c6482a6162ced3369b418e51212741d0a7c4adb4 in [49138848807](https://github.com/hsdarestani/beonmeet/actions/runs/49138848807) with three live synthetic journeys. Stage 12 is tracked in [49151049818](https://github.com/hsdarestani/beonmeet/actions/runs/49151049818) for 5983d083821a041bdece5b74e9faf8a3065ae18c, whose [push verification](https://github.com/hsdarestani/videojob/actions/runs/49150996179) succeeded.

[Publisher store probe](https://github.com/hsdarestani/publisher/actions/runs/49150016502) verified Apple app 6846818536, name VideoJob, SKU VIDEOJOB-IOS, bundle de.aplussolution.videojob and zero uploaded builds at probe time. It verified Google API access for de.aplussolution.videojob. A 404 for generated APKs of version code 1 did not establish version-code availability. The Google Play console opened developer record 5407401102636608516 and app record 4973566133089573823. The app setup and trader status remained outstanding when inspected.

Use `ops/publisher-production.json` only for VideoJob's production application record. The production variant requires an independently commissioned HTTPS API ending in /api/, an explicit store version/build number, job-scoped Android upload signing or the iOS distribution keychain and a matching App Store profile. Configure `EXPO_PUBLIC_API_URL` in the Publisher application's build environment after verifying production isolation. Publisher provides version/build and signing inputs at runtime. Validate Google version-code availability and the Play upload certificate before uploading. Keep the existing internal workflow on its sandbox variant. Local acceptance covers Expo native config and Android project generation, TypeScript, unit tests and shell syntax. Real Android signing, Xcode archiving, SDK and entitlement checks, physical device tests and both store uploads remain pending.

### Draft store copy

Confirm every description against the submitted build before saving the listings. Germany, Austria and Switzerland, with German primary and English secondary. Category: Business.

| Field | Deutsch | English |
|---|---|---|
| Name | VideoJob | VideoJob |
| Subtitle | Jobs entdecken per Video | Discover jobs through video |
| Short description | Entdecke Jobs in kurzen Videos, bewirb dich und chatte mit Arbeitgebern. | Discover jobs in short videos, apply and chat directly with employers. |
| Keywords | jobs,stellenangebote,arbeit,bewerbung,karriere,recruiting,jobvideos | jobs,job search,career,apply,recruitment,hiring,job videos |
| Release notes | Erste Version von VideoJob mit Jobsuche per Video, Bewerbungen und Nachrichten. | The first VideoJob release introduces video job discovery, applications and messaging. |

**Deutsch.** Lerne offene Stellen in kurzen Videos kennen. Entdecke Jobs, speichere interessante Angebote und bewirb dich direkt in der App. Wenn gegenseitiges Interesse besteht, kannst du mit dem Arbeitgeber schreiben. Unternehmen stellen offene Positionen im Video vor und verwalten Bewerbungen an einem Ort.

**English.** Get to know open roles through short videos. Discover jobs, save listings you want to revisit, and apply in the app. When there is mutual interest, you can message the employer. Companies can present vacancies through video and manage their applications in one place.

Before submission, collect captures from the signed release, establish verified support, privacy and deletion URLs, provide authorized reviewer accounts, and complete the rating, privacy and trader declarations for the actual release.

## Production activation inputs

| Area | Exact record or setting | Outstanding input or verification |
|---|---|---|
| Publisher app | [VideoJob app 6](https://publisher.smarbiz.sbs/apps/6/) · Build config `env.EXPO_PUBLIC_API_URL` | Set the approved, independently deployed HTTPS production endpoint ending in `/api/`. The staging hostname is reserved for synthetic traffic. |
| Backup | [Smarbiz-Backup VideoJob integration](https://github.com/hsdarestani/Smarbiz-Backup/pull/3) · destination, age recipient, retention | Approve the off-site bucket/prefix, public recipient key and retention schedule. Record a complete production-style database and media restore before activation. |
| Apple | [App 6846818536](https://appstoreconnect.apple.com/apps/6846818536/distribution/ios/version/inflight) · App Privacy, Age Rating, App Review, Availability | Finish actual production disclosures, reviewer access, device captures and DACH territories. Check the editable version against the signed build before attaching it. |
| Google Play | [App 4973566133089573823](https://play.google.com/console/u/0/developers/5407401102636608516/app/4973566133089573823/app-dashboard) · App content, App integrity, store listing and testing | Confirm the upload certificate in App integrity, trader details, Data safety, reviewer access, content/target audience and account-specific release eligibility. |
| Product and legal | DACH privacy, terms, employment/AI review and commercial provider configuration | Approve legal copy, retention, real providers, integration credentials, entitlement prices and spending caps. Associate the exact store products only after prices and purchase treatment are approved. |

[Publisher 49153471378](https://github.com/hsdarestani/publisher/actions/runs/49153471378) verified the local graphics and app-specific signing preparation. Record 6 has both store accounts and two listing drafts. Distribution archive, device acceptance, provider acceptance, store submission and release approval are separate pending gates.
