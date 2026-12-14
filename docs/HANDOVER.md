# Engineering handover

## Public launch · 14 December 2026

- **Production is public** at `dd34490598de31efb50428c364388fe5deba2c3f`, which only differs from CI-verified `85a98b0` in documentation. Reused the identical API image and built the necessary public-mode web image. [Cutover](https://github.com/hsdarestani/beonmeet/actions/runs/49302856946) reached the public marker and passed application startup but the final connection step returned 255. [Independent protected readback](https://github.com/hsdarestani/beonmeet/actions/runs/49303868124) succeeded: current and public mode, migrations, scanner, worker pong, all colocated health checks and live `email_links=true`, `local_signup=false`, approved policy 1.0. The restricted previous marker is not a valid public rollback; preserve this public image as the baseline for future public rollouts.
- **iOS submitted.** The owner published App Privacy; [Publisher run](https://github.com/hsdarestani/publisher/actions/runs/49300599840) confirmed `WAITING_FOR_REVIEW` on Build 6. Manual release; no replacement build.
- **Google Data Safety accepted.** Owner exported 782 rows, 14 categories. Eleven evidence-backed corrections to collection purposes/sharing for the visible recruiter profile were applied while preserving other responses. [Publisher API acceptance](https://github.com/hsdarestani/publisher/actions/runs/49301124758). [Existing Build 5 review validation](https://github.com/hsdarestani/publisher/actions/runs/49301396273) rejected non-draft release creation because this is a draft app; the uncommitted edit was discarded. First production review submission must be completed through Play Console. Owner explicitly deferred trader status; do not change it or replace Build 5.
- **Transactional email:** actual [Resend SMTP probe](https://github.com/hsdarestani/beonmeet/actions/runs/49301808586) accepted and owner confirmed mailbox receipt. Secured dedicated sending credential and configuration are deployed; 11 expiring preview users and 18 demo companies retired, dedicated reviewer tenant retained. The live public API accepted a real verification-link request through [readback](https://github.com/hsdarestani/beonmeet/actions/runs/49303868124); The [targeted mail readback](https://github.com/hsdarestani/beonmeet/actions/runs/49304641481) found one Resend submission attempt and a valid retained verification reference for the authorized mailbox, with no pending task or recorded delivery failure. Owner mailbox receipt of this registration link and final on-link account creation remain to be confirmed. No paid services or new backup infrastructure.
- Scope register remains 101 built/27 partial. No claim of all requirement or device acceptance; remaining independently implementable work includes office-scoped member access and additional preference/translation coverage, while provider, signature, paid-feature and native acceptance gaps remain explicitly documented.

## Verified final launch continuation · 14 December 2026

- Production `85a98b0c56321d15c3a8c1d8451ea3d4e8112e32` is live, rollback `9b15ac0abfee1c58455834108ca58b9ab7f29129`. Exact-head [CI](https://github.com/hsdarestani/videojob/actions/runs/49297948776) passed 140 backend tests, 18 main browser checks and mobile checks. [Protected rollout](https://github.com/hsdarestani/beonmeet/actions/runs/49297986069) passed all four live checks, migrations, worker, health and colocated checks. Legal version 1.0 is approved; enrollment remains closed.
- [Publisher read-only check](https://github.com/hsdarestani/publisher/actions/runs/49297709698) verified no VideoJob compliance profile or Data Safety CSV. The current Play draft export is needed to preserve prior responses; the account owner must declare trader status. The owner will publish Apple App Privacy manually, then submit the attached Build 6 through the existing Publisher workflow. Neither store submission has been confirmed.
- Resend Free signup/domain/scoped credential and actual mailbox delivery remain owner/provider gated. The new runtime email protections and web preview fixes are deployed; native artifacts and screenshots are unchanged. The matrix remains 101 built and 27 partial, not full acceptance.

## Final launch continuation · 14 December 2026

- The live restricted homepage loaded. Both Cloud Browser store sessions redirect to their sign-in forms; the supplied Publisher release 82 page returned HTTP 404. The existing Publisher repository still contains the pinned Build 6 submission workflow. No new store declarations or submissions have been confirmed.
- Source-backed remaining declarations are in [STORE_PRIVACY_CHECKLIST.md](STORE_PRIVACY_CHECKLIST.md). Maintain the original releases and legal text.
- Tightened the runtime email gate in API and worker, including the verified-sender marker and authenticated encryption; added best-effort free Resend attempt budgets with a separate optional notification cap. Four focused mailbox tests passed locally. No sender credentials or live delivery have appeared. Leave public enrollment closed.
- Updated the web editor so changing a trim, template or caption stops playback and invalidates the review and approval; distinguish a successful upload from a failed refresh. Team invitation and delivered-video date formatting now follow the selected language. Keep F-073/F-079/F-139 partial pending applicable acceptance and broader scope. No native binary or screenshot changes.
- Existing restricted deployment remains the last verified revision until exact-head CI and the scoped rollout succeed.

## Current checkpoint · 14 December 2026

- Production is at `9b15ac0abfee1c58455834108ca58b9ab7f29129`, following `1920ed9`. [Production evidence](https://github.com/hsdarestani/beonmeet/actions/runs/49257285241)
- iOS Build 6 is valid and attached to version 1.0. All six screenshots, free pricing, the Business category, age rating and encryption readback passed. Publish the App Privacy data-use answers in App Store Connect, then rerun the established submission workflow on the same draft. Apple is configured for manual release. [Final delivery status](FINAL_DELIVERY_STATUS.md)
- Google Play reviewer access and IARC content rating are complete. Android Build 5 remains in the production draft. Complete the remaining Data Safety answers and the account-owner trader declaration. Read back the production and review state after submission.
- Public registration is closed pending an authorized Resend account, domain verification, a scoped key and real delivery. Use the existing [mail procedure](LEGAL_AND_MAIL.md) and protected host deployment. Keep paid features disabled for initial rollout.
- Requirements remain 101 built and 27 partial in the 128-row [requirements matrix](TRACEABILITY.md). Run `python ops/verify_scope.py` to validate the counts.

## Stage 06 · 13 December 2026

Confirmed 8fb2eb810b44eebdf32a1735a8ef278bc2e3456e live and ead70f8253c21ff713d247941f893b7e7b44c29d as rollback in run 49092650223. Three live scenarios passed. See RELEASE.md. Migrations through 0003. Baseline 30 built, 49 partial, 49 open, zero cross-platform accepted. No later media or revocation commit was present on PR 1 at recovery.

Continue through the existing BeOnMeet ops/videojob-readonly-20261213 branch only. Preserve the deployment lock and check current, previous, capacity, migration rehearsal and exact-SHA CI before changing staging. Keep uploads, real accounts, outbound mail and admin disabled publicly. No live backup destination or signing authority confirmed. Follow RUNBOOK.md and leave phases 6–12 open.

## Recovery · 5099397
30 built, 69 partial, 29 open, zero cross-platform accepted. Run 49094346159 passed. Locally 57 passed and one PostgreSQL-only skip. Rehearsed the 0003 → 0006 + 0005 → 0007 → 0008 upgrade on SQLite with a legacy message, including prior app read/write on the upgraded schema. Only new tables and nullable columns. CI now repeats this in separate PostgreSQL database vj_upgrade. Next integrate the web and mobile clients and check the new branch CI before stage-07. Last verified stage remains 8fb2eb8.

## Integrated clients · migrations through 0011
31 built, 76 partial, 21 open, zero cross-platform accepted. Local production web build, isolated mailbox and CV approval browser journey passed. SQLite suite at ee40b80 had 68 passes and one skip. Four billing cases subsequently passed. Mobile TypeScript and 16 domain tests passed. Next check full CI including upgrade, browser and mobile, then stage-07 with current 8fb2eb8 and prior ead70f8. Do not enable external delivery or uploads. Publisher debug and simulator builds require separate evidence.

## Stage 07 confirmed

Live baseline c9097438a94fb65f7c5dab8e782b6f0b22bf2efc through 0011. CI 49098644913 and deployment 49098695281 passed including three live scenarios. Publisher 49098539150 produced debug Android APK/AAB and an iOS simulator app. Disposable encrypted DB and media recovery passed in 49098639614. See RELEASE.md for limits. 31 built, 76 partial, 21 open and zero final acceptances. Rehearse the next upgrade from this baseline.

## Stage 08 confirmed · 13 December 2026

Live and previous markers were 13b132855fc47c4f90a08e4cbc1831978be55a1d and c9097438a94fb65f7c5dab8e782b6f0b22bf2efc. Upgrade rehearsal must use 13b1328 as the old application. 48 built, 80 partial, no open rows and no final cross-platform acceptances at that revision. See RELEASE.md. Preserve the existing public sandbox restrictions, lock, capacity checks and signing and backup gates.

## Chat continuation · mobile employment and country filters

Added bilingual native search options for all employment types, including distinct apprenticeships and internships, and the DACH country selector. Native query construction rejects unsupported filter values. Added backend eligibility/filter regression coverage and native query tests. F-113 and F-114 remain partial pending exact-head CI and device acceptance (F-113 also needs work eligibility preference acceptance). No migration, deployment or provider activation. Next: verify CI, exercise filters on native device, then close F-086 custom application questions with candidate/recruiter acceptance evidence.

## Chat continuation · application questions

F-086 now preserves question wording at submission and renders paired questions/answers in candidate and authorized recruiter web/mobile history and exports. Legacy submissions have numbered answers without inventing question wording. Withdrawal and anonymity still redact question/answer data for recruiters. Added focused backend regression and extended the existing cross-session browser journey. Fixed F-113/F-114 evidence labels to match ops/verify_scope.py (prior mobile CI passed; backend-web had stopped at the matrix format gate). F-086, F-113 and F-114 remain partial pending exact-head CI and applicable client acceptance. No schema migration or external activation.

## Chat continuation · candidate preferences and availability

Native profile now edits salary range, currency, period, hours, civil start date, DACH work permits and relocation. Optional numeric/date fields can be cleared on both clients without stale preferences. Incoming invitations are hidden when a candidate pauses availability or makes their profile private; existing acceptance authorization remains enforced. Focused API and native tests added for F-034/035/038/113. Keep rows partial until exact-head CI and client evidence are checked. No migration or external activation.

## Chat continuation · companies and recruiter access

Fixed optional profile representation regression found in CI 49117841216 (mobile passed). Company owners can manage existing location lists; candidate web/mobile can fetch dedicated company overview, verification, follower count and current vacancies. Company page excludes unapproved/non-ready video IDs. Extended real membership revocation tests across two office vacancies, applications and analytics; added company ownership, verification, location and visibility regression. F-060/061/063/064/068/069 remain partial pending exact-head CI and UI acceptance; branch-specific office permissions are not introduced. No migration or external activation.

## Closure batch 1 of 10 · application and support

Instant apply now has an explicit server-side flag with a fresh locked profile check, and only visible opted-in candidates without questions may use it. Application after an eligible employer invitation records a single match and consumes the invitation. Existing invite acceptance shares the same lock order, preserves the candidate snapshot and hides stale terminal invitations. Added existing support tickets to both client interfaces, with validation, refresh and staff response/status display. F-003/004/040/045/046/138 progressed; no status promotion pending CI and relevant acceptance. No migrations or provider changes.

## Closure batch 2 of 10 · candidate profile and media

Exact-head CI 49118617366 and 49118612126 passed at fb01434. Promoted F-004/034/035/038/040/086/113/114/138 to built (development path, not cross-platform release acceptance). Native extended profile and document picker, private asset list, approval/revocation/delete, introduction preview and consent-based PDF-to-draft added; web intro upload and clearable profile fields added. Kept uploads disabled in public sandbox. F-026/027/028/029/032 remain partial pending new CI and real client acceptance; intro sharing beyond owner remains unimplemented. AI CV and external identity remain separate batches. No migrations or provider changes.

## Closure batch 3 of 10 · employer dashboard and company profile

Both CI runs 49119371820 and 49119367148 passed at d37b507. Promoted F-026/027/029/032/061/062/068/069 to built (development path only). Added owner-scoped vacancy title/description editing and irreversible close, preserving existing applications and billing rules. Added location filter, publication state and empty-company dashboard. Company overview now plays approved vacancy videos and exposes scoped moderated reviews with flagging; mobile can submit eligible reviews for moderation. F-060/063/064/065/066/070 remain partial until applicable acceptance. Location filter is not separate office-level authorization. Intro sharing and live identity still pending. No migration or external activation.

## Closure batch 4 of 10 · video publication

CI 49120825229 and 49120830050 passed at bf0cd41. Promoted F-060/064/065/066/070 to built (development path, not release acceptance). Added migration 0022_video_order for a stable, employer-selected primary clip and up to three distinct approved clips. Explicit order cannot resurrect revoked or unready media. Owners can replace/reorder clips from the existing vacancy management form; native employers can upload and review their job videos in the private media screen. Web studio requires preview playback to reach its selected end before approval. F-071/073/078/079/083 remain partial pending exact-head CI and device/editor acceptance; native editor and external AI generation still pending. No public uploads or external activation. Rehearse migration from Stage 08 before deployment.

## Closure batch 5 of 10 · AI advisory client parity

Exact-head CI 49121439583 and 49121434756 passed at 7ead037, including migration 0022. Promoted F-083 to built (development path). Added native AI studio with explicit consent, policy, authorized purpose/target selection, application cap, premium allowance, provenance, private editable draft, review/discard, CV version save, usage and reviewed application transfer to the manual form. Web now transfers reviewed vacancy descriptions and application notes into editable manual forms without automatic publication or submission. Added contract tests for private CV review/activation and career/interview/alternatives isolation and native request builder. No provider keys or spend enabled. AI capabilities remain partial pending exact-head CI and live approved-provider acceptance; F-005 full approved signal inventory and F-091 production recruiter recommendation scope are not closed. Native video editing, actual device tests and media acceptance remain pending. No new migration.

## Closure batch 6 of 10 · hiring and notification client parity

Exact-head CI 49122456578 and 49122452883 passed at f7a8af3. Promoted F-030/031/048/049/077/102/103/104/132 to built for development/mock-adapter paths only; approved live AI providers remain a launch gate. Added native version-bound agreement preview, explicit delivery/receipt/void/authorization/envelope actions, private post-hire feedback, authenticated version copy and evidence JSON download, in-app candidate notifications with consented daily-deduplicated profile visits, native simulated push settings and web calendar list. F-055/057/058/112 remain partial pending exact-head CI and acceptance; external calendar synchronization, native push delivery, PDF artifact and authorized signature provider still require work. Receipt acknowledgement is not signing. No external activation, new spend or migration.

## Batch 7 · shift decisions and community safeguards
CI 49123134493 and 49123130746 passed at a4cdc85; F-058 promoted to built (in-app only). Added role-scoped shift request decisions, capacity and conflict checks under candidate/shift locks, booking state readback, stricter course provider parsing and fair attendance expiry. No migration or external activation. F-105 remains partial until client integration and CI.

Batch 7 client integration: native community connects pool membership/revocation, employer pool read, referrals, moderated event proposals, fair/booth attendance, Q&A and moderation, approved HTTPS courses. Web/native shift panels connect creation, direct booking, reviewed requests and cancellations. F-105/106/107/108/111/115 stay partial pending exact-head CI and device/browser acceptance. No live conferencing provider activated.

## Closure batch 8 of 10 · billing and refund safety

Exact-head CI 49123925265 and 49123930463 passed at 2ec5feb. Promoted F-108/111/115 to built in development based on existing tests plus native community integration. Added native billing overview, invoice allowlist, subscription and posting entitlement status, dev-only cancellation, voucher redemption and production request lifecycle, native paid sponsorship labels and premium company marker. Migration 0023 records full refunds of one-off payments and prevents replay or early refund ordering from reactivating boosts or issuing usable posting credits; consumed posting links remain for manual reconciliation. No native external checkout links or real payments enabled. Partial refunds, refund policy for already consumed postings, approved commercial terms, actual provider and app-store purchase integration remain release blockers. New CI and migration rehearsal required.

## Closure batch 9 of 10 · operations and security

Exact-head CI 49124933574 and 49124941159 passed at dd2f643; F-116/125/128/137 promoted to built for development/test scope only. Added permission-filtered Django operations dashboard, human company approval/suspension and report decisions with required evidence/reason audit, restricted nonstaff-account suspension/restoration and session/device revocation, read-only membership and audit screens, human holds and owner appeal API for previously scanned media. Malware/worker quarantine cannot be released by human content appeal. Restoring a held asset requires new owner approval and does not restore old attachment grants. Added sandbox filtering on recruiter application reads and posting validation. Migration 0024 and admin/API regression tests pending CI. Automated semantic moderation, native/web appeal UI, office-specific authorization, real provider credentials and end-to-end live acceptance remain open. No deployment or external activation.

Batch 9 follow-up: added web/native owner appeal submission and review status; distinct required decision_reason field prevents a reporter's original reason from being mistaken for staff evidence. Still no automated semantic moderation or live provider enablement.

## Closure batch 10 of 10 · integration candidate

Both CI runs 49126425482 and 49126430550 passed at 55ab0a4. Promoted F-045/047/129/130/131/133/135 to built for verified development paths. Added mobile language persistence and comparable advertised vacancy salary readback, sponsored labels on initial feed, multi-company block regression and active/same-sandbox media-owner checks. No new migration. The ten-batch target has not closed all 128 IDs: the remaining partial rows and final release gates stay explicit. Stage 08 remains the last confirmed deployment until the protected exact-head stage workflow succeeds. Do not equate development status, CI, staged synthetic flows or internal binaries with full acceptance. No public activation, provider spend or store release authorized.

## Stage 10 candidate · session and playback recovery

Stage 09 markers confirmed by BeOnMeet 49137301832. Three demo POST 500s and missing records. Reproduced HTML 500 after clean_demo left a browser pair cookie. Restart orphaned sessions, preserve CSRF, return JSON API errors, check both clients. Limit cross-pair video sharing to the seed studio's approved eight-second generated studies on original and visible copied jobs in sandbox. No migration. Six targeted backend checks, 35 mobile checks and web TypeScript passed locally. Verify push CI and protected stage-10 (base 2d98c36, rollback 13b1328) before UI work. No activation.

## Stage 11 candidate · web, operations and native polish

47e30b6 passed CI 49137471088 and protected deployment 49137510510, including all three live journeys. Verified live JSON sign-in and HLS progress. Rollback 2d98c36. Next promote this UI batch from 47e30b6 with the same gates. No migration after 0024. Reviewed candidate and employer layouts at 320/360/390/1280px in DE/EN, expanded panels and an application through match, plus five permission-scoped admin pages locally. Local playback journey, two operations tests, native TypeScript, 35 tests and Expo exports passed. Android retries transient Maven errors at most twice. Use Publisher internal QA only, pinned to this commit. Debug builds need Metro. No device sign-off, complete feature acceptance, production providers, off-site backup approval, public registration or store authorization. Consult RELEASE.md and the scope matrix before public rollout.

## Release continuation · reviewed shifts

Verified Stage 11 deployed c6482a6162ced3369b418e51212741d0a7c4adb4 in BeOnMeet run 49138848807. Three live journeys passed and the API health endpoint responded. CI 49138750916 passed. Publisher 49138830801 produced internal Android and iOS simulator builds.

F-105 now lets candidates request fully occupied reviewed shifts on web and native while keeping direct booking unavailable at capacity. The backend still requires an eligible application and grants one confirmation under PostgreSQL contention. Four focused PostgreSQL tests, web TypeScript and 35 native tests passed locally. No migration. Scope stays at 95 built and 33 partial until further acceptance. Check this commit's CI before staging promotion, then verify F-105 on web and physical devices.

Play Console opens the existing VideoJob record and shows app setup and trader status outstanding. App Store Connect leads to sign-in. Production hosting, signed Publisher builds, provider acceptance and both store submissions remain open.

## Native release configuration

F-140 production variant uses de.aplussolution.videojob, explicit store versions and a separate HTTPS API. Added Publisher production build commands and verification checks for the native signing paths. Local Expo config/prebuild and 38 native unit tests passed. No signed release artifacts, native device acceptance or uploads. Publisher 49150016502 verified both API records, including the Apple bundle/SKU and zero Apple builds. Google build 1 availability still needs confirmation. Stage 12 49151049818 targets the prior F-105 commit, whose CI 49150996179 passed. Exact production hostname, Publisher application configuration, signing material, providers and backup approval are pending. See RELEASE.md for the store copy and release checks.

## Stage 12 confirmed and employer privacy

Staging now runs 5983d083821a041bdece5b74e9faf8a3065ae18c with rollback c6482a6162ced3369b418e51212741d0a7c4adb4. Three live journeys passed in 49151049818. The native release configuration passed 49151535207, and production-targeted Expo JavaScript exports for both platforms passed locally. The read-only Publisher host readiness workflow 49151676657 stopped before connecting because the protected SSH connection or host fingerprint configuration was absent. API store identity verification from 49150016502 is still valid evidence.

F-037 lets a candidate find and block an approved employer without an active vacancy from web/native privacy settings. The lookup is tenant scoped, excludes blocked and unapproved companies, uses a request body and returns no-store responses. Candidates can remove a block from a suspended company. Three targeted backend tests and the local Chromium persistence journey passed. Added a live smoke check to the existing staging privacy journey. Keep F-037 partial pending exact-commit CI, promotion and native device acceptance. No migration or provider activation.

## Versioned agreement PDF

F-112 now generates a private PDF for the requested unvoided agreement UUID and attaches the original UTF-8 terms. Web downloads the version-specific PDF, and native shares it from app-private temporary storage. The existing JSON evidence copy remains available. Unauthorized recruiters, candidates before delivery and stale versions are denied. Nine hiring tests, strict schema, web TypeScript, 38 native unit tests and both mobile JavaScript exports passed locally. No migration. Approved country-specific templates, signature provider activation and real-device file sharing/acceptance remain open. No signature or legal status is issued by downloading the copy.

Privacy commit 77d1fbac5d7a6dddbbd2c76685b363980340b1fd passed CI 49152266262. Stage 13 is tracked in 49152293603. The pre-promotion staging-health check 49152266274 hit the previous revision and returned 404 for the new lookup. Re-run the failed check after confirmed promotion.

## Publisher registration and release graphics

Publisher created VideoJob's internal production app record 6 and linked the existing Apple and Google accounts only after each confirmed access to the exact external record. German and English listing drafts were saved. See Publisher run 49153039282. A new public production API and an eligible signed build remain launch prerequisites.

Stage 13 49152293603 confirmed privacy commit 77d1fbac5d7a6dddbbd2c76685b363980340b1fd and passed its staging employer-blocking smoke. Stage 14 49153081973 is tracking the verified PDF commit 1e124247d66b4e7c55851689431560277df74c70 (CI 49152725383).

The launcher icons and Play graphics use the current VideoJob mark and color palette. The icons are configured in Expo and Android prebuild generated the launcher resources. See docs/store for the Play icon and both 1024 × 500 localized feature graphics. Actual store screenshots remain pending for signed native builds.

## Release checkpoint

Stage 14 49153081973 confirmed staging on 1e124247d66b4e7c55851689431560277df74c70 with rollback 77d1fbac5d7a6dddbbd2c76685b363980340b1fd. Three live browser scenarios and worker checks passed. The privacy change also passed the post-promotion rerun of 49152266274. F-037 is now built for development/staging, with physical device and final release acceptance still open. Graphics commit 2105e9fda32e9b3c77788e7ed98ebbbfa512c8e6 passed CI 49153352049.

Publisher 49153471378 verified five draft graphic assets, created the app-specific Android upload key and obtained the current iOS App Store provisioning profile. No signed application artifact or submission exists. Play Console shows no app bundles and no releases. Apple App Store Connect API verified zero Apple builds in 49150016502. The next build needs an isolated, approved HTTPS production API in Publisher's VideoJob build environment. See RELEASE.md for the owner decisions.

## Remaining-product completion · demonstration and ranking batch

- New isolated demo commerce and identity workflows use migration 0027. Account owners can select example products, confirm simulated checkout, renew/cancel, refund an invoice, consume example posting/AI units, inspect receipts, and preview a labeled boost without activating placements. Candidate and employer interfaces include German and English demo status. Staff review synthetic identity submissions via Django admin → Demo identities (approve/reject/revoke); no files or identity-provider claims are accepted. The demo tables are not consulted by production billing, premium, credit, promotion or genuine identity code.
- Ranking now distinguishes swipe skip from explicit disinterest and applies independently weighted recent likes, saves, views and coarse watched duration after adult learning consent. Explicit radius searches receive a bounded proximity preference. Reset clears new behavioral signals. Existing discovery and new demo lifecycle tests passed locally (13). No actual payment, identity verification or store changes. 
- Existing public enrollment configuration and previous store builds are untouched. Pending exact-revision CI, public deployment and native consolidated release.

## Office access and native gallery batch

- Migration 0028 adds opt-in restricted recruiter grants. Old memberships retain company-wide access; owners can set selected registered cities at invitation and after enrollment (empty scope denies all private jobs); owners can revoke grants. Removed company locations revoke office grants. Existing job/application access, interview acceptance, analytics, shift decisions and recruiter discovery now use office scope. Company-wide event and talent-pool administration remains restricted for office-only members. Web and native team views expose access settings.
- Native gallery selection uses Expo's system media picker, preserves file uploads as a separate option, validates duration/size and opens the existing private clip workflow. Native export now requires preview completion and invalidates prior approval when edit parameters change.
- Local recommendation evidence is now provided for real, named recruitment applications without network transfer; candidate discovery exposes only matching terms derived from visible profession, not hidden profile data. No automatic selection or rejection, and no live ATS vendor is implied.
- First batch exact-head CI failed a feed query-budget assertion (extra consent lookup); moved consent gate into the SQL subquery, preserving the three-query target. Focused local tests passed (15 discovery/scope/demo, 18 office/ATS/community); web and native TypeScript passed. No public cutover or new store submission yet.

## Final requirements · application media, editor, calendar and moderation

- F-028 adds consented sharing and replacement of one approved introduction video after submission on web and native. Older grants on that application are removed atomically; other applications retain their own grants. Anonymous, terminal and blocked applications reject sharing.
- F-055 adds a revocable interview calendar subscription (migration 0029). External clients receive only generic titles and scheduled times, with stable event IDs. The private URL is shown once when generated. Cancelling an interview removes it from the feed; revoking or rotating the URL invalidates the old token.
- F-073/F-079 add portrait framing, title placement and audio removal to the web and native previews and server export. Older recipes retain their original render defaults.
- F-134 adds local English/German OCR sampling for public video uploads and flags specific recruitment payment requests. A flagged asset stays private pending human review; moderators have a permission-checked preview. The tool does not recognize all policy violations or analyze speech.
- Local media, scheduling and operations tests passed (32), including subscription rotation and per-application introduction replacement. Strict schema generation and migration drift checks passed. Production rollout and signed device acceptance are pending.

## Final requirements · provider connections and discovery

- F-025 adds Google authorization code with PKCE and Apple authorization code, signed ID-token validation, nonce/state verification, one-time return redemption, password-confirmed linking and unlinking, and web/native sign-in against pre-linked accounts. No email-based account linking. Configure the dedicated Google OAuth client and Apple Services ID with the callback paths `/api/identity/providers/google/callback/` and `/api/identity/providers/apple/callback/`. Provision the corresponding `VJ_LOGIN_*` secrets on the VideoJob host before live provider acceptance.
- F-057 adds opt-in Expo interview push enrollment, device-bound revocation, provider tickets/receipts and duplicate prevention (migration 0030). For real delivery, provide the Expo project ID and FCM/APNs credentials for VideoJob, the Android Google services configuration for Publisher, and the scoped `VJ_EXPO_PUSH_ACCESS` secret on the host. The 15-minute window sends only a generic reminder.
- F-097 adds a revocable company ATS pull connection (migration 0031). The employer labels the destination and creates its bearer key. The candidate separately opts in per application. Feed reads use stable application references for upserts and tombstones. An integrator starts each pass at `/api/ats/feed/`, sends the returned `next` cursor as `?after=ID` until null, and matches records on their stable `reference`. Unlinking also requires the destination operator to remove any retained copies. No vendor-specific job sync or vendor account was configured.
- F-005/F-091 improve occupation matching using German and English equivalents and place relevant, visible candidate professions first without excluding others. Anonymous candidates remain unscored and their private information is never used. Human hiring decisions remain separate.
- The first PR checkpoint passed backend/unit, worker, web build and native export checks. Its Chromium run found a duplicated accessible name in the editor. The following commit distinguishes title placement from template selection.
- F-063 assigns a vacancy to a named office independently of its public city (migration 0032). Unassigned and pre-existing vacancies retain city-based scoping. F-140 adds native company enrollment and vacancy publishing, editing, clip order, closing and candidate discovery. Native listing creation uses the same server entitlements and permission checks as web.
- F-106 adds direct WebRTC broadcasts with VideoJob-owned room admission, temporary signaling, host controls and a cap of eight live viewers. Registered native users open the same room in their browser with a short-lived, room-scoped credential. Cross-network reliability needs deployment of the optional ICE/TURN configuration (`VJ_LIVE_ICE_URLS`, `VJ_LIVE_TURN_SECRET`) and physical-device acceptance. No meeting vendor is involved.
- F-107 adds a dedicated fair agenda with authorized sessions from multiple exhibitors, parent-registration checks and web/native navigation to live video and moderated Q&A.

## Final requirements · photo video, offers and fulfilment

- F-078 renders two to six licensed JPEG or PNG images and reviewed editable captions into a private portrait video on the existing worker. Both clients preview each scene before queuing the render. The AI assistant can send a reviewed storyboard to the composer when a real approved model is configured. The composer uses FFmpeg and does not generate imagery.
- F-112 adds private country-specific company templates and an optional candidate signing URL on an allowlisted provider host (migration 0033). Only the existing authenticated callback marks a contract signed. Store the provider callback secret and approved hosts and countries on the VideoJob host.
- F-127 adds an authorized operator working video upload from the existing admin order (migration 0034). Scanning completes before private preview and manual delivery. Ownership transfers to the requester for a separate publishing decision. Existing manually approved deliveries retain their workflow. The production-service terms gate remains in effect.
- German error feedback and candidate matching explanations are available in the added workflows. The traceability release table lists the current checks and outstanding acceptance, including real provider credentials and device coverage.
- Local Chromium opened an authenticated host camera preview and exchanged WebRTC offers and answers with a separately authenticated viewer. The executor gathered no ICE candidates, so remote video playback is not verified. The interface keeps a visible connection status and gives viewers a separate audio control.

## Production deployment and Publisher release

- Merged [PR #5](https://github.com/hsdarestani/videojob/pull/5) and verified source revision `a92bdb9526fff1cd756123d408c2a94cea115782` with [main CI](https://github.com/hsdarestani/videojob/actions/runs/49329162433). It ran 152 backend and 40 native tests, exported both Expo targets, and passed the Chromium release suite.
- [Production rollout](https://github.com/hsdarestani/beonmeet/actions/runs/49382495374) verified the exact deployed revision, current migrations, worker health, scanner readiness and enabled public enrollment. The production sign-in options expose no configured Apple or Google provider yet.
- [Publisher release 83](https://publisher.smarbiz.sbs/releases/83/) uses the same revision, version 1.0, Build 7, jobs 1640 and 1641, internal track, and automatic submission disabled. [Artifact verification](https://github.com/hsdarestani/publisher/actions/runs/49382709901) independently checks the AAB and IPA against the revision and confirms the release has no store submissions.
