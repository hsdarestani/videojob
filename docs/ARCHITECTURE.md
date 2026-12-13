# Architecture and decision record

## ADR 001 · Modular Django application

Use Django REST Framework for ownership checks, transactional writes and staff operations. Keep HTTP and Channels on one ASGI application. Discovery, recruitment, media, accounts and messaging have separate query or service boundaries within jobs. A shared transactional database avoids distributed commits between application, event and audit rows. Workers receive identifiers. Websocket events invalidate client state after commit and never include a profile or message. Clients must re-read authorized resources. A polling fallback handles disconnections. A durable notification outbox, delivery retries and recipient preferences remain open.

Next.js renders both browser experiences on one origin. The local rewrite normalizes slashes. The staging edge routes API and sockets directly to ASGI. Expo and React Native use short-lived bearer credentials stored in SecureStore and hashed in the database. The native app currently supports existing candidate accounts, swipes, playback, saves and confirmation for simple applications. It needs registration, onboarding, profile management, document selection, employer tools, notifications, accessible alternatives and device testing.

## ADR 002 · Search and data

PostgreSQL 16 with PostGIS installed on staging. Current radius filtering uses bounded spherical SQL math to keep SQLite tests portable. Migrate to indexed geography after validating distances and plans against representative DACH data. Keep the eligibility query authoritative even if a future index returns stale IDs. Filter company approval, tenant, time window, suspension, blocks, application history and explicit skips before ranking. Display salary disclosure is a small positive tie-breaker in the development score. Title, city and employment preferences are heuristic. No model is deployed.

The document identifies occupation/industry, distance, salary, employment, qualifications, hours, availability, likes, saves, applications, views/watch duration, skips, disinterest, follows, recency, pay disclosure, popularity and listing quality. Validate all 18 signals, relevance fallback, sponsored caps, reset semantics, explainability, bias and churn before activation. Do not rank using protected traits or allow AI to reject applicants.

## ADR 003 · Files and video

Private UUID assets move from queued to processing to ready or quarantine. Owner approval is separate from scan state. The development worker expects clamdscan, probes formats and duration and emits HLS at 360×640 and 720×1280. Adaptive masters and segments pass permission checks. Synthetic staging studies use an internal generator only. No user file uploads on that host. Before enabling uploads, deploy a verified malware scanner, isolate decoders from data and networks, validate container and stream dimensions, remove embedded metadata, enforce storage quotas, test revocation, reconcile orphaned tasks and add signed delivery. The optional S3 adapter is not yet wired to worker paths. Evaluate R2 and alternatives with regional processing, deletion, egress and key controls.

## ADR 004 · External services

Use separate capabilities for drafted advice, billing, calendars and signatures in jobs/providers.py. They are interface contracts. The development database runs without paid integrations. For AI, obtain approved processing locations, evaluate redaction and record a human decision for each assisted application. For payments require an approved catalog, verified webhook signatures, event replay protection and a reconcilable ledger. For calendars require minimal scopes, encrypted grants and reversible sync. For signatures validate evidence against contract type and country with counsel. For Apple, Google, SMS, identity, registry checks, push, maps and ATS connectors evaluate sandbox access, deletion, provider quotas and outage behavior before accepting a vendor. No prices or vendors approved.

## ADR 005 · Trust boundaries

A profile is private by default. Recruiters require an explicit company membership. The sandbox adds a random pair boundary around cloned vacancies. Its synthetic verification flag never represents a real registry check. Anonymous applications exclude free text and attachments and return a redacted projection. Disclosure requires the applicant's explicit consent. Documents are separately authorized and inaccessible after withdrawal. Anonymous messages remain restricted until disclosure. Resolve how to support redacted chat, questions and anonymous CVs before launch. The 17 state names are stored in jobs/models.py. The development transitions are provisional and have no authority over contracts.
