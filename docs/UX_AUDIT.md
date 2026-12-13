# VideoJob interaction review

This is a partial acceptance record for the recruitment branch, 14 December 2026. The [requirements register](TRACEABILITY.md) remains authoritative for product scope. Production acceptance is open.

## Rendered evidence

These captures use separate local synthetic sessions in Chromium. Job titles with numeric suffixes distinguish test runs. Data, viewport height and scroll position can differ. The former chat was part of the application page. The new view shows a real invitation before acceptance.

| Journey | Original | Revised |
|---|---|---|
| Application conversation, 390 px | [Embedded form](ux/chat-before.png) | [Conversation and invitation](ux/chat-after.png) |
| Candidate applications, 320 px | [Empty overview](ux/candidate-Bewerbungen-320-before.png) | [Overview and inbox](ux/candidate-Bewerbungen-320-after.png) |
| Candidate profile, 320 px | [Form](ux/candidate-Profil-320-before.png) | [Completion and shortcuts](ux/candidate-Profil-320-after.png) |
| Employer vacancies, 1280 px | [Overview](ux/employer-Stellen-1280-before.png) | [Search and metrics](ux/employer-Stellen-1280-after.png) |
| Search, 320 px | [Expanded form](ux/search-before.png) | [Compact filters and results](ux/search-after.png) |
| Organization, 320 px | [Account tools first](ux/company-before.png) | [Company profiles first](ux/company-after.png) |

## Acceptance matrix

Scores are provisional for the observed web states only. 1 means unfinished, 2 functional with significant friction, 3 basic, 4 professional and 5 premium. NR means insufficient rendered evidence. Every row below remains open. Missing platform or state coverage cannot pass by averaging. Assess hierarchy, consistency, usability, interactions, task completion, mobile comfort, accessibility, recovery and perceived speed before closing each row.

| Surface | Evidence and observations | Score | Outstanding acceptance |
|---|---|---|---|
| Welcome, sign-in, candidate role and registration | Local form, password reveal, age and consent, live private role selector | 3 | Interrupted enrollment, long errors and employer registration |
| Verification, federation and recovery | Local fixtures do not establish live delivery | NR | Sender, approved documents, device handoff and resets |
| Terms, privacy, imprint and account deletion | German titles split mid-word and language versions appeared together at 320 px. Revised reading layout, language links and viewport regression coverage | 3 | Legal approval, reader checks and live link verification |
| Feed, details, folders and preferences | Touch and keyboard navigation, save, language and theme changes, preview playback | 3 | Constrained bandwidth, interruption, exhaustion and long text |
| Search, map and filter disclosure | Local listings, map layers, salary selection restored across navigation and reset | 3 | Permission denial, narrow-screen filter recovery and large result sets |
| Application submission and status | Screening answers, stage history, withdrawal and empty lists | 3 | More complex histories and assistive technology |
| Inbox, unread, notifications and reminders | Separate list, latest shared message ordering, scoped reads and conversation links | 3 | Multiple devices, high volume and push handoff |
| Candidate and recruiter conversation | Embedded form replaced. Lost response retry yielded a single persisted reply. Employer note excluded. Direct link and interview acceptance exercised | 3 | Full keyboard and reader checks, completed block and long sessions. Document access limited to existing application grants |
| Interview details and calendar | Candidate accepted a dated invitation and calendar API included the application | 3 | Rescheduling, timezone transitions and external calendar clients |
| Shift selection and allocation | Request, capacity, approval and cancellation in paired sessions | 3 | Concurrent final seat and native calendar behavior |
| Profile, files and account privacy | Completion, private CV, approval, use and revocation across reload | 3 | Public preview, long portfolios, denied uploads and media permissions |
| Candidate and employer community | Empty event lists, referral navigation and private pool restriction | 2 | Populated events, reviews and validation |
| Employer dashboard, vacancies and talent | Search, metrics, publishing, gesture and keyboard invitations | 3 | Larger portfolios, reporting and empty pipelines |
| Company, verification and team access | Company details moved above account tools. Tested editing Kern Studio among three organizations | 3 | Owner and member comparison, real logo uploads and verification transitions |
| Agreements and signatures | Version details and confirmation revised | NR | Signed lifecycle, rejected versions and PDF sharing |
| Plans, payments, receipts and refunds | Provider fixtures only | NR | Approved prices, real callbacks and recovery |
| Operations dashboard and review queues | Local staff queue checks, filters, bounded pages and permission tests | 3 | Individual decisions, audit detail and all permission combinations |
| Other staff tools, support, assisted creation and studio | Partial functional coverage | NR | Detailed visual review and failure states |
| Android and iOS, all applicable rows | Source changes, unit checks, production JS exports and Expo prebuild | NR | Signed builds, physical devices, keyboard, insets, TalkBack, VoiceOver, sharing and store captures |

## Reproduction and limits

Use the repository browser test environment and set VJ_CAPTURE to a private absolute directory. The layout and conversation specs write synthetic screenshots there. The layout loop checks document overflow at 320, 360, 375, 393, 430, 768 and 1280 pixels on the main candidate and employer tabs. It does not establish keyboard comfort, contrast or screen reader behavior. The flow spec covers two sessions, offline recovery and withdrawal. The conversation spec drops the response after a real write and verifies the retry against the stored history.

The existing live installation returned healthy database status and exposed a restricted preview. Public signup and email links were disabled. The live preview does not demonstrate the revised branch. No customer accounts or external recipients were used for this review.

## Paired browser checks on 14 December

- [Match at 320 pixels](ux/chat-320.png). Two separate accounts exercised a single instant swipe submission, a matched conversation and a reply without manually firing an online event. The employer unread count went from one to zero on opening the conversation. The candidate received the reply and cleared the count. Enter added a line break and the composer remained visible after reducing the viewport to 320 × 395. This simulates reduced viewport space only. The physical keyboard gate remains open.
- [Confirmed reservation](ux/booking.png). A candidate requested a reviewed shift and the employer confirmed it. The candidate cancelled in My shifts. The schedule emptied and the slot regained capacity. Web score 3 pending more device and accessibility coverage.
- [Comparison](ux/pay.png). Two synthetic employers posted comparable jobs. The candidate saw both public offers sorted by pay. Empty comparison, mismatched currencies, periods, blocked companies and suspended jobs have API coverage. Web score 3 pending a long list and device review.
- Anonymous match acceptance exposed no snapshot until the candidate explicitly shared the profile. A separate interrupted-send test exercised retry, interview acceptance, calendar membership and preserved drafts during reporting.
