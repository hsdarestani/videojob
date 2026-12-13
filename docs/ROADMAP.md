# Delivery roadmap

The source is Video Job App requirements v0.1, 13 December 2026. Preserve every selected ID in TRACEABILITY.md. Engineering waves below are independent of approval phases. Estimates are rough person-weeks of combined product, engineering and verification work assuming provider sandboxes exist. They exclude vendor lead time, external legal review and store review. Re-estimate after discovery. These ranges are neither budget approval nor release dates.

| Workstream | Depends on | Exit evidence | Effort |
|---|---|---|---|
| 1 Accounts | Consent policy | Recovery, verified email, phone and social clients | 4–7 |
| 2 Profiles | 1, scanning | All 26 fields, CV versions, visibility, youth cases | 6–10 |
| 3 Organizations | 1 | Verified authority, location grants and immediate revocation | 5–9 |
| 4 Video | 2, 3 | Safe editing, multi-clip HLS, ingest and delivery load | 8–14 |
| 5 Feed | 4, explicit signals | Four feeds, reset, ranking and device frame tests | 6–10 |
| 6 Search | 3, 5 | All 11 filters, maps and fallback labels | 4–8 |
| 7 Applications | 2, 3, 5 | Approved document snapshot and retry-safe gestures | 4–7 |
| 8 Matching | 7 | Dual paths, consent release and anonymous redaction | 4–7 |
| 9 Messaging | 8 | Durable delivery, reconnect, push and abuse tests | 5–9 |
| 10 Interviews | 9 | Provider reconciliation, reminders and DST tests | 4–8 |
| 11 ATS | 3, 7–10 | All transitions, collaboration, exports and metrics | 7–12 |
| 12 AI | 2–11, review | Every AI feature evaluated and independently overridable | 10–20 |
| 13 Shifts | 7, 10 | Contention, cancellations and approval rules | 4–7 |
| 14 Contracts | 11, 13 | Reviewed country flows, evidence and revocation | 6–12 |
| 15 Live and fairs | 3, 4, 9 | Room moderation, admission and capacity rehearsal | 8–16 |
| 16 Billing | Catalog decisions | Entitlements, tax, reversals, reconciliation and sponsorship | 8–14 |
| 17 Operations | Every wave | Moderation, reporting, support, audit and data rights | 8–14 |
| 18 Integration and release | Every wave | Restore, incident drill, device matrix, acceptance and stores | 8–16 |

Plan for a product owner, bilingual UX designer, backend and platform engineers, web and native engineers, video specialist, accessibility and QA automation, security and privacy specialists, and ML evaluation support. Run independent client and backend work concurrently after contracts stabilize. Each wave needs negative tests, audit and user-facing evidence.

## Confirmed phase 1–5 constraints

All professions in DE, AT and CH, 16+ with safeguards, registration before use, optional candidate verification, approved companies and staffing agencies, German and English, three visibility modes, multiple blocked companies, swipe and one-click applications, maximum 90-second introductions and 180-second vacancies, up to three questions, optional salary with ranking preference, and all 128 features including monetization. The launch target is unchanged.

## Reversible decisions

Adults only for sensitive test actions while safeguarding is unresolved. Use profession and city as provisional application prerequisites, confirmation by default, full-screen typography for non-video cards, private profiles by default, one worker slot and synthetic staging pairs. Profile age is self-asserted only. No claimed age assurance. The role switch on staging is a testing aid. It is unavailable outside sandbox mode.

## Decisions for product owner and specialists

- Phase 6 needs authority evidence, recruiter and office permissions, ownership transfer, review eligibility, employer tools, statuses and transitions, reapplication invitations, analytics, live rooms and fair controls.
- Phases 7–9 need assisted application limits, profile and document selection, essential fields, ranking weights, consented training inputs, sponsored frequency, design and pricing. Confirm anonymous question behavior, job cards, premium bundles and provider spend.
- Phases 10–12 need approved administrative powers, moderation appeals, retention per data class and country, safeguards for 16–17 year olds, labor and contract review, data processors, signature assurance, integrations, acceptance thresholds and release authorization. No compliance certification is implied.

## Capacity and recurring cost model

For a planning scenario of 1,000 clips per month at 60 seconds and 8 Mbit/s original input, originals take about 60 GB monthly. Two streams at 0.48 and 1.55 Mbit/s plus 0.096 Mbit/s audio per rendition add about 16.7 GB before packaging. At 100,000 plays averaging 20 seconds and 1.2 Mbit/s, expect about 300 GB of transfer. Multiply monthly retained bytes by the approved retention window and storage unit price. Add delivery requests, transfer, compute, backup copies, scanning, observability, SMS, verification, AI usage, live attendee minutes, payment and signing fees. No external tariff or incremental server budget assumed. Measure sustained encoding throughput before scaling.
