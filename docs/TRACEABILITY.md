# Launch traceability · v0.1

Confirmed original IDs in source order. Acceptance checks are proposed engineering tests. Built means a working development path, partial means a subset, open means no claim. Test names refer to backend/jobs/test*.py test_* and may cover only one case. No full multi-client acceptance or launch clearance yet.

The 128 IDs below match the v0.1 catalog in original order. Final release status and current evidence are recorded in [Final delivery status](FINAL_DELIVERY_STATUS.md).

| ID | Functional requirement | Dependencies | Acceptance check | State | Automated evidence | Privacy and security |
|---|---|---|---|---|---|---|
| F-001 | Vertical short-video feed like TikTok | Jobs, signals, playback | Only active clip plays and next is buffered on a narrow device | built | — | Exclude blocked, applied, expired. Limit tracking |
| F-002 | Swipe up to next job | Jobs, signals, playback | One forward gesture advances exactly once, including at the end | built | — | Exclude blocked, applied, expired. Limit tracking |
| F-003 | Swipe right to apply | Jobs, signals, playback | Right swipe honors confirmation mode and cannot submit twice | built | instant_application_consent_and_match | Exclude blocked, applied, expired. Limit tracking |
| F-004 | One-click application button | Jobs, signals, playback | Completed profile submits once and disappears from all feeds | built | application, instant_application_consent_and_match | Exclude blocked, applied, expired. Limit tracking |
| F-005 | AI-personalized feed | Jobs, signals, playback, AI adapter | All 18 approved signals are evaluated with reset and fairness checks | built | industry_learning_opt_in_reset_and_identity_invariance, reset_preserves_saved_jobs_and_applications_without_learning_from_them, equally_ranked_vacancies_vary_employers_without_weakening_relevance | Exclude blocked, applied, expired. Limit tracking; no autonomous rejection |
| F-006 | Like jobs | Jobs, signals, playback | Toggle persists across devices and respects public count choice | built | signals | Exclude blocked, applied, expired. Limit tracking |
| F-007 | Save jobs | Jobs, signals, playback | Named folders survive reload and deadline reminders respect consent | built | signals, saved_folders, deadlines_opt_in_revoke_and_application | Exclude blocked, applied, expired. Limit tracking |
| F-008 | Share jobs | Jobs, signals, playback | Shared link opens exact permitted vacancy after login | built | discovery_links | Exclude blocked, applied, expired. Limit tracking |
| F-010 | Follow companies | Jobs, signals, playback | Follow and unfollow update Following and company totals | built | signals | Exclude blocked, applied, expired. Limit tracking |
| F-011 | Conventional job listing view | Jobs, signals, playback | List mirrors feed eligibility and opens the same detail | built | discovery_links | Exclude blocked, applied, expired. Limit tracking |
| F-012 | Interactive job map | Jobs, signals, playback | Switch location, pay and profession layers with manual or consented GPS input | built | multiple_cities_and_nearest_first, radius_edge_and_comparable_salary | Exclude blocked, applied, expired. Limit tracking |
| F-013 | Job title search | Eligible job query, index | Partial title match excludes unrelated vacancies | built | filters | Minimize location, require GPS permission |
| F-014 | Location and radius | Eligible job query, index | Radius boundary and multiple saved locations work without GPS | built | filters, multiple_cities_and_nearest_first, radius_edge_and_comparable_salary | Minimize location, require GPS permission |
| F-015 | Salary | Eligible job query, index | Salary floor respects currency and gross period | built | filters, radius_edge_and_comparable_salary | Minimize location, require GPS permission |
| F-016 | Industry | Eligible job query, index | Industry selection excludes unrelated industries | built | filters | Minimize location, require GPS permission |
| F-017 | Full-time, part-time, mini-job, apprenticeship | Eligible job query, index | Each of four specified types returns only matching jobs | built | filters | Minimize location, require GPS permission |
| F-018 | Home office and remote work | Eligible job query, index | Remote selection excludes onsite work | built | filters | Minimize location, require GPS permission |
| F-019 | Work experience | Eligible job query, index | Experience ceiling includes exact threshold | built | filters | Minimize location, require GPS permission |
| F-020 | Working hours and shifts | Eligible job query, index | Hour and shift filters combine with other filters | built | filters, exact_filters | Minimize location, require GPS permission |
| F-021 | Employer benefits | Eligible job query, index | Benefit filter matches full selected tag | built | filters, exact_filters | Minimize location, require GPS permission |
| F-022 | Jobs without experience | Eligible job query, index | Zero experience excludes positive requirements | built | filters | Minimize location, require GPS permission |
| F-023 | Immediately available jobs | Eligible job query, index | Immediate filter excludes later starts | built | filters | Minimize location, require GPS permission |
| F-024 | Email registration | Accounts, media, consent | Register once with email and consent, verify ownership and resume session | built | registration, mailbox, mail_boundaries, public_enrollment | Private default, youth gate and erasure |
| F-025 | Apple and Google sign-in | Accounts, media, consent, external adapter | Both verified providers link without account takeover | partial | oauth_link_signin_and_single_use_callback | Private default, youth gate and erasure |
| F-026 | Personal candidate profile | Accounts, media, consent | All 26 fields round trip with visibility and deletion controls | built | profile, extended_profile_fields_round_trip | Private default, youth gate and erasure |
| F-027 | Profile photo | Accounts, media, consent | Approved photo renders only to allowed viewers | built | explicit_photo_grant, image_type_confusion | Private default, youth gate and erasure |
| F-028 | Introduction video | Accounts, media, consent | Reject clips over 90 seconds and honor visibility | built | application_introduction_video, share_and_replace_introduction_for_one_application, video_duration_limits_before_export | Private default, youth gate and erasure |
| F-029 | Upload CV | Accounts, media, consent | Scanned PDF can be approved, attached and revoked | built | cv_versions, cv_preview_requires_owner_consent, owner_revocation_is_durable | Private default, youth gate and erasure |
| F-030 | AI CV creation | Accounts, media, consent, AI adapter | Editable generated draft never publishes without consent | built | ai_cv_review_stays_private_until_separate_approval | Private default, youth gate and erasure; no autonomous rejection |
| F-031 | AI CV parsing and import | Accounts, media, consent, AI adapter | Parsed fields have provenance and require review | built | ai_provenance | Private default, youth gate and erasure; no autonomous rejection |
| F-032 | Upload certificates and references | Accounts, media, consent | Scanned references are accessible only to approved recipients | built | certificate_explicit_recipient_and_revocation | Private default, youth gate and erasure |
| F-033 | Skills and languages | Accounts, media, consent | Multiple skills and languages persist and can be removed | built | profile | Private default, youth gate and erasure |
| F-034 | Salary expectations | Accounts, media, consent | Preserve gross range, period and EUR or CHF | built | preferences, work_preferences_clear_and_round_trip | Private default, youth gate and erasure |
| F-035 | Availability and preferred working hours | Accounts, media, consent | Start date and hours survive timezone changes | built | preferences, work_preferences_clear_and_round_trip | Private default, youth gate and erasure |
| F-036 | Identity verification | Accounts, media, consent, external adapter | Optional verified badge reflects revocation | built | badges, demo_identity_lifecycle | Private default, youth gate and erasure |
| F-037 | Hide profile from current employers | Accounts, media, consent | Blocking two companies removes access across their locations | built | anonymity, block_multiple_companies_across_locations, company_lookup_for_privacy_blocks | Private default, youth gate and erasure |
| F-038 | Open to job offers | Accounts, media, consent | Only open or active opted-in profiles appear to recruiters | built | availability_controls_invitations | Private default, youth gate and erasure |
| F-039 | Apply without cover letter | Visibility, jobs, snapshots | Submit without message or cover letter | built | application | No identity leak, record consent and human decisions |
| F-040 | Apply using saved profile | Visibility, jobs, snapshots | Snapshot selected profile, CV and approved documents at submission | built | application, instant_application_consent_and_match | No identity leak, record consent and human decisions |
| F-041 | Optional personal application message | Visibility, jobs, snapshots | Optional text delivered intact and hidden if anonymous | built | application | No identity leak, record consent and human decisions |
| F-042 | Real-time application status | Visibility, jobs, snapshots | Status arrives without reload and recovers after reconnect | built | socket_revocation | No identity leak, record consent and human decisions |
| F-043 | Withdraw application | Visibility, jobs, snapshots | Withdrawal persists and disables further recruiter changes | built | application | No identity leak, record consent and human decisions |
| F-044 | Application history | Visibility, jobs, snapshots | Ordered events include time, vacancy and final outcome | built | application | No identity leak, record consent and human decisions |
| F-045 | Employer-initiated candidate requests | Visibility, jobs, snapshots | Only eligible candidates can receive and accept invitations | built | requests, deck_revocation, instant_application_consent_and_match | No identity leak, record consent and human decisions |
| F-046 | Mutual matching | Visibility, jobs, snapshots | Both interest paths create one match with animation and chat | built | requests, application, instant_application_consent_and_match | No identity leak, record consent and human decisions |
| F-047 | Anonymous application | Visibility, jobs, snapshots | Withhold identity and file metadata until explicit release | built | anonymity, identity_consent | No identity leak, record consent and human decisions |
| F-048 | AI job-fit indicator | Visibility, jobs, snapshots, AI adapter | Explain job fit with correction and human review | built | ai_fairness | No identity leak, record consent and human decisions; no autonomous rejection |
| F-049 | AI-assisted applications (individual approval) | Visibility, jobs, snapshots, AI adapter | Cap daily proposals and require per-application approval | built | ai_approval | No identity leak, record consent and human decisions; no autonomous rejection |
| F-050 | Direct chat | Applications, events, provider | Both parties exchange messages after unlock with isolation and reconnect | built | messages, socket_revocation, identity_consent | Participant checks, opt-out and revocation |
| F-054 | Schedule interviews | Applications, events, provider | Both parties can propose and book each meeting type | built | messages, interview_clock, bilateral_rescheduling | Participant checks, opt-out and revocation |
| F-055 | Integrated calendar | Applications, events, provider, external adapter | Calendar shows accepted times and provider sync avoids duplicates | built | overlap_host_cancel_and_reminders, calendar_subscription_rotation_cancellation_and_revocation | Participant checks, opt-out and revocation |
| F-056 | Automatic appointment reminders | Applications, events, provider, external adapter | Rescheduling cancels stale reminders | built | overlap_host_cancel_and_reminders, bilateral_rescheduling | Participant checks, opt-out and revocation |
| F-057 | Push notifications | Applications, events, provider, external adapter | Opt-out and invalid device tokens prevent delivery | partial | interview_push_requires_opt_in_and_deduplicates, push_optout_invalid_and_replay | Participant checks, opt-out and revocation |
| F-058 | Notification when employer views profile | Applications, events, provider | Eligible view produces a deduplicated privacy-safe alert | built | talent_and_visits | Participant checks, opt-out and revocation |
| F-060 | Dedicated company profile | Membership, operator review | Verified company page displays its own data | built | company, company_insights, company_profile_locations_and_verification | Scope access by organization and office |
| F-061 | Verification badge | Membership, operator review | Badge cannot be set by recruiter and disappears on revocation | built | company_profile_locations_and_verification | Scope access by organization and office |
| F-062 | Logo and description | Membership, operator review | Logo and description persist with safe image handling | built | owner_logo | Scope access by organization and office |
| F-063 | Multiple locations | Membership, operator review | Multiple offices are addressable and permission scoped | built | office_permissions, same_city_offices_do_not_share_recruiter_access | Scope access by organization and office |
| F-064 | Published job video overview | Membership, operator review | Only live videos for selected company appear | built | company_insights, company_profile_locations_and_verification | Scope access by organization and office |
| F-065 | Employee reviews | Membership, operator review | Moderated employee feedback can be reported | built | review_eligibility | Scope access by organization and office |
| F-066 | Application process reviews | Membership, operator review | Application feedback requires eligible participation | built | review_eligibility | Scope access by organization and office |
| F-067 | Company culture and benefits | Membership, operator review | Culture and benefits are editable per company | built | company_content | Scope access by organization and office |
| F-068 | Multiple recruiters per account | Membership, operator review | Revoking recruiter access takes effect immediately across locations | built | invite_revoke | Scope access by organization and office |
| F-069 | Company profile with followers | Membership, operator review | Followers count updates after following and blocking | built | company_insights, company_profile_locations_and_verification | Scope access by organization and office |
| F-070 | Employer web dashboard | Membership, operator review | Dashboard manages owned vacancies and applicants with no tenant leakage | built | company_insights, company_content, vacancy_management_owner_scope_and_close | Scope access by organization and office |
| F-071 | Upload short videos from gallery | Approval, storage, worker | Pick clip, reject over 180 seconds, scan and stream valid file | built | video_duration_limits_before_export, webm_audio_hls_and_thumbnail_on_nonfilesystem_store | Quarantine uploads, check ownership and limits |
| F-073 | Integrated video editor | Approval, storage, worker | Trim, preview and save without changing source | built | edited_video_exports | Quarantine uploads, check ownership and limits |
| F-077 | AI job description creation | Approval, storage, worker, AI adapter | Employer approves editable job copy before publishing | built | ai_employer | Quarantine uploads, check ownership and limits; no autonomous rejection |
| F-078 | AI video creation from images and text | Approval, storage, worker, AI adapter | Render licensed inputs only after preview and approval | partial | slideshow_renders_ordered_private_scenes | Quarantine uploads, check ownership and limits; no autonomous rejection |
| F-079 | Video templates | Approval, storage, worker | Template customization survives export | built | edited_video_exports, slideshow_renders_ordered_private_scenes | Quarantine uploads, check ownership and limits |
| F-081 | Work location and employment type | Approval, storage, worker | Country, city and employment type persist to details | built | company | Quarantine uploads, check ownership and limits |
| F-082 | Scheduled publication | Approval, storage, worker | Job withheld until scheduled instant in correct timezone | built | filters | Quarantine uploads, check ownership and limits |
| F-083 | Multiple videos per vacancy | Approval, storage, worker | Select primary clip and play all in details | built | media, primary_video_order_and_revocation | Quarantine uploads, check ownership and limits |
| F-084 | Job postings without video | Approval, storage, worker | Publish and discover a card without an asset | built | company | Quarantine uploads, check ownership and limits |
| F-085 | Automatically deactivate expired postings | Approval, storage, worker | Expired vacancy vanishes and rejects new submissions | built | filters | Quarantine uploads, check ownership and limits |
| F-086 | Custom application questions | Approval, storage, worker | Reject fourth question and show answers to authorized reviewers | built | company, custom_application_questions | Quarantine uploads, check ownership and limits |
| F-087 | Applicant overview | Applications, recruiter grants | Each recruiter sees only permitted applicants | built | application, inbox_cursor | Tenant filtering, redact anonymous data and audit |
| F-088 | Swipe candidate profiles | Applications, recruiter grants | Swipe and accessible alternative select same candidate | built | deck_revocation, requests | Tenant filtering, redact anonymous data and audit |
| F-089 | Accept or reject candidates | Applications, recruiter grants | Recruiter records decision and rejected candidate is notified | built | application, decision_receipts | Tenant filtering, redact anonymous data and audit |
| F-090 | Filter candidates by qualification | Applications, recruiter grants | Qualification filters respect consent and anonymity | built | ats_export | Tenant filtering, redact anonymous data and audit |
| F-091 | AI candidate recommendations | Applications, recruiter grants, AI adapter | Show explainable suggestions without auto rejection | built | advice_scope | Tenant filtering, redact anonymous data and audit; no autonomous rejection |
| F-092 | Shortlist candidates | Applications, recruiter grants | Shortlist survives reload and is visible to authorized team | built | ats_export | Tenant filtering, redact anonymous data and audit |
| F-093 | Internal notes | Applications, recruiter grants | Private notes never appear in candidate API or exports | built | messages | Tenant filtering, redact anonymous data and audit |
| F-094 | Automatic application acknowledgement | Applications, recruiter grants | Exactly one acknowledgement per committed submission | built | ats_export, decision_receipts | Tenant filtering, redact anonymous data and audit |
| F-095 | Message templates | Applications, recruiter grants | Only authorized recruiters can reuse scoped templates | built | templates, scoped_template_send | Tenant filtering, redact anonymous data and audit |
| F-096 | Export candidate data | Applications, recruiter grants | Export contains only currently authorized fields and logs access | built | ats_export | Tenant filtering, redact anonymous data and audit |
| F-097 | Integrate existing recruiting systems | Applications, recruiter grants, external adapter | Retry ATS sync without duplicate candidates | built | ats_pull_is_consent_bound_and_emits_stable_tombstone | Tenant filtering, redact anonymous data and audit |
| F-098 | Video view and application statistics | Applications, recruiter grants | Views and submissions match deduplicated source events | built | company_insights, video_analytics | Tenant filtering, redact anonymous data and audit |
| F-099 | Cost per application | Applications, recruiter grants | Show attributed spend per application with zero handling | built | costs | Tenant filtering, redact anonymous data and audit |
| F-100 | Collaborative CV and application management | Applications, recruiter grants | Shared edits preserve history and respect document revocation | built | collaboration, collaboration_revocation | Tenant filtering, redact anonymous data and audit |
| F-101 | Salary comparison between companies | Matching, integrations, events | Compare equivalent currency and periods with privacy thresholds | built | comparison, compare_published_employers | Consent, human review and purpose limitation |
| F-102 | AI career advisor | Matching, integrations, events, AI adapter | Advice can be corrected and deleted | built | ai_fallback, ai_coaching_and_alternatives_are_private_advice | Consent, human review and purpose limitation; no autonomous rejection |
| F-103 | AI interview coaching | Matching, integrations, events, AI adapter | Coaching session gives editable private feedback | built | ai_coaching_and_alternatives_are_private_advice | Consent, human review and purpose limitation; no autonomous rejection |
| F-104 | AI alternative career suggestions | Matching, integrations, events, AI adapter | Suggest alternatives without changing preferences | built | ai_coaching_and_alternatives_are_private_advice | Consent, human review and purpose limitation; no autonomous rejection |
| F-105 | Book short-term jobs and shifts | Matching, integrations, events | Concurrent requests never exceed shift capacity in either mode | built | reservations, capacity_race, reviewed_shift_capacity_and_scope, reviewed_shift_capacity_race, my_shifts_and_closed_booking_cancellation | Consent, human review and purpose limitation |
| F-106 | Live recruiting | Matching, integrations, events, external adapter | Moderated live room admits allowed attendees only | partial | live_room_restricts_signaling_and_removes_banned_viewer | Consent, human review and purpose limitation |
| F-107 | Virtual career fairs | Matching, integrations, events, external adapter | Attendees navigate multiple authorized booths and sessions | built | live_room_restricts_signaling_and_removes_banned_viewer | Consent, human review and purpose limitation |
| F-108 | Referral program | Matching, integrations, events | Referral attribution is deduplicated with abuse controls | built | referral_attribution | Consent, human review and purpose limitation |
| F-109 | Trending jobs and popular employers | Matching, integrations, events | Trending lists use bounded time and eligible employers | built | popular_window_private_counts_and_eligibility | Consent, human review and purpose limitation |
| F-110 | Daily personalized job recommendations | Matching, integrations, events | Daily opt-in digest omits applied and blocked jobs | built | daily_digest_consent_explicit_interest_and_revocation | Consent, human review and purpose limitation |
| F-111 | Talent pool | Matching, integrations, events | Pool membership requires consent and allows revocation | built | talent_and_visits | Consent, human review and purpose limitation |
| F-112 | Digital employment contracts and signatures | Matching, integrations, events, external adapter | PDF and template signing preserve evidence and validate callbacks | partial | verified_signature_and_private_feedback, agreement_pdf_preserves_version_and_private_access | Consent, human review and purpose limitation |
| F-113 | Discover jobs abroad | Matching, integrations, events | Select another DACH country and show work eligibility preferences | built | filters, internship_and_apprenticeship_filters, work_preferences_clear_and_round_trip | Consent, human review and purpose limitation |
| F-114 | Internships and apprenticeships | Matching, integrations, events | Internship and apprenticeship jobs are separately discoverable | built | internship_and_apprenticeship_filters | Consent, human review and purpose limitation |
| F-115 | Professional development and courses | Matching, integrations, events | Course detail and participating provider links open safely | built | fair_and_provider | Consent, human review and purpose limitation |
| F-116 | Free basic candidate tier | Entitlements, provider ledger | Basic candidate access requires no payment method under approved limits | built | limit_redemption_and_rollback | Signed events, no raw payment data, isolate tenants |
| F-117 | Free basic job postings | Entitlements, provider ledger | Free listing entitlement consumed exactly once | built | limit_redemption_and_rollback | Signed events, no raw payment data, isolate tenants |
| F-118 | Paid video boosts | Entitlements, provider ledger | Only paid and relevant boosts receive time-limited visibility | built | paid_label_relevance_and_spacing, demo_purchase_lifecycle | Signed events, no raw payment data, isolate tenants |
| F-119 | Monthly employer subscriptions | Entitlements, provider ledger | Renewals and cancellations update access idempotently | built | checkout, ledger, demo_purchase_lifecycle | Signed events, no raw payment data, isolate tenants |
| F-120 | Pay per job posting | Entitlements, provider ledger | A single verified payment activates one posting | built | paid_posting, one_off_full_refund_replay_and_order, demo_purchase_lifecycle | Signed events, no raw payment data, isolate tenants |
| F-123 | Premium company profiles | Entitlements, provider ledger | Premium profile elements expire with entitlement | built | premium_refund, demo_purchase_lifecycle | Signed events, no raw payment data, isolate tenants |
| F-124 | Premium candidate subscriptions | Entitlements, provider ledger | Premium benefits follow candidate subscription lifecycle | built | checkout, isolation, premium_refund, demo_purchase_lifecycle | Signed events, no raw payment data, isolate tenants |
| F-125 | Sponsored feed videos | Entitlements, provider ledger | Label sponsorship and enforce relevance and frequency | built | paid_label_relevance_and_spacing | Signed events, no raw payment data, isolate tenants |
| F-126 | Paid AI features | Entitlements, provider ledger, AI adapter | AI entitlement respects metered limits and refunds | built | variant_entitlement, demo_purchase_lifecycle | Signed events, no raw payment data, isolate tenants; no autonomous rejection |
| F-127 | Video production service | Entitlements, provider ledger | Production request tracks quote, consent and delivery | partial | delivery, operator_uploads_working_delivery_then_transfers_ready_clip | Signed events, no raw payment data, isolate tenants |
| F-128 | Custom enterprise packages | Entitlements, provider ledger | Approved negotiated limits apply only to contracted tenant | built | limit_redemption_and_rollback | Signed events, no raw payment data, isolate tenants |
| F-129 | Central admin dashboard | RBAC, audit, clients | Staff-only dashboard exposes scoped operations and audit | built | staff_operations_company_report_and_suspension | Least privilege, data minimization, access logs |
| F-130 | User and company management | RBAC, audit, clients | Suspension prevents login or company publication | built | staff_operations_company_report_and_suspension | Least privilege, data minimization, access logs |
| F-131 | Company review and approval | RBAC, audit, clients | Manual reviewer records evidence and approval before posting | built | company, staff_operations_company_report_and_suspension | Least privilege, data minimization, access logs |
| F-132 | AI fake job detection | RBAC, audit, clients, AI adapter | Flag suspicious vacancy for human review with reasons | built | ai_employer | Least privilege, data minimization, access logs; no autonomous rejection |
| F-133 | Report and block | RBAC, audit, clients | Block immediately and route report to reviewer | built | anonymity, staff_operations_company_report_and_suspension | Least privilege, data minimization, access logs |
| F-134 | Automated content moderation | RBAC, audit, clients, AI adapter | Quarantine flagged media with review and appeal | partial | media_review_appeal_and_no_quarantine_bypass | Least privilege, data minimization, access logs; no autonomous rejection |
| F-135 | Revenue and user statistics | RBAC, audit, clients | Aggregate user and revenue totals reconcile to source events | built | staff_scopes_and_currency_totals | Least privilege, data minimization, access logs |
| F-136 | Subscription and invoice management | RBAC, audit, clients | Invoice access and cancellation respect tenant scope | built | ledger, staff_scopes_and_currency_totals, cancel, demo_purchase_lifecycle | Least privilege, data minimization, access logs |
| F-137 | Vouchers and discount codes | RBAC, audit, clients | Concurrent redemption respects usage and expiration | built | limit_redemption_and_rollback, concurrent_redemption | Least privilege, data minimization, access logs |
| F-138 | Integrated support system | RBAC, audit, clients | Support tickets isolate users and retain conversation status | built | templates, support_ticket_response_and_isolation | Least privilege, data minimization, access logs |
| F-139 | Multilingual support | RBAC, audit, clients | German and English cover all surfaces with persistent selection | partial | — | Least privilege, data minimization, access logs |
| F-140 | Web version alongside iOS and Android | RBAC, audit, clients | Web and both native clients pass shared scenarios | partial | — | Least privilege, data minimization, access logs |

### Additional automated evidence · continuation

- F-001–004, F-007, F-008, F-011, F-047, F-139 and F-140 have browser evidence in web/tests/discover.spec.ts and flow.spec.ts. The former exercises a selected result after following, keyboard and pointer navigation, diagonal suppression, anonymous confirmation and Escape, a persisted folder, exact deep link, narrow viewport and axe. The shared link requires login and the same eligible audience. Sandbox pairs intentionally cannot follow each other's links.
- F-003 and F-047 also have mobile/gestures.test.mjs. F-054/055 have web/tests/time.spec.ts. JS and Chromium tests do not establish device acceptance. Folder reminders, caption workflows and full translation remain open.

F-024 includes restricted enrollment and password reset through Django mail, tested by web/tests/mailbox.spec.ts with a temporary local outbox and two browser sessions. The public staging build has no enrollment path. External delivery, operational monitoring and signed-device verification remain unaccepted.

F-045, F-070 and F-088 include web/tests/employer.spec.ts. The recruiter can browse by company, inspect aggregate metrics and use keyboard, pointer or button selection. Only a separate confirmation creates an invitation. F-067 uses the existing company description for culture and a separate list of benefits. No name or approval mutation is permitted through that endpoint.

5099397 adds gated advisory text tasks, CV drafts, review eligibility, private referrals, opt-in visits, event enrolment and moderated text rooms, appointment reminders and a signature callback. AI tests use simulated responses. Shared task coverage does not establish individual provider quality. No external delivery, live streaming, legal signature acceptance or device approval claimed.

Integration through 0011 connects Assistant, account privacy, interviews and hiring, network, coordinate map, collaboration, and a gated subscription ledger. F-099 uses owner-entered attributed spend, with a null average at zero applications. F-110 is an opt-in on-demand list. Stripe transport and signed test fixtures are local simulations. No payment, tax or live entitlement acceptance. Native domain and screen coverage remains partial.

Chromium regression coverage includes account, map, community, team, and assistant specs. The staff advisory UI test simulates the AI HTTP responses, with separate server permission tests. Daily picks rotate on the UTC day within relevant groups. No autonomous hiring decisions.

### Post Stage 07 integration

Development evidence in DISCOVERY.md, IDENTITY.md, MEDIA.md, ATS.md and BILLING.md. F-054 and F-056 exercise both proposers, all meeting modes and cancellation followed by new bookings. F-057 is a simulated device and receipt on reminder refresh only. Background transport, native registration and APNs/FCM delivery remain open. F-117 tests consumption under an explicit local allocation only. F-001–004, F-008, F-015 and F-083 have native controls with domain tests, pending device evidence. Built indicates development coverage only.

Native integration extends F-007, F-024, F-026, F-033, F-037–038, F-040, F-042, F-045–047, F-050, F-054–056 and F-133. TypeScript and 25 domain tests cover the integrated app including calendar and messaging state. Enrollment finishes in the browser. Physical interaction and push transport remain unverified. F-005 tests consent and reset for industry learning, with full 18-signal assessment outstanding.

F-002 and F-012 passed Chromium discover.spec.ts and map.spec.ts including end-of-feed, reverse swipe and geolocation input. F-042/044/050 passed flow.spec.ts with an offline candidate, employer match and chat, reconnect without reload, reply and withdrawal history. The local browser exercises online-event recovery, with separate server socket revocation coverage. See ATS.md for F-089/094/095/098/100, MEDIA.md for F-073/078/079, DISCOVERY.md for F-118/125, PRODUCTION_SERVICE.md for F-127. The integrated native tree passed 26 tests and both Expo exports. No cross-platform acceptance inferred.

F-140 production variant checks in `mobile/app.config.test.mjs` verify the store identity, explicit versioning and rejection of the staging API. Signed devices and production integrations are still required for parity acceptance.

## 14 December follow-up on the 32 development gaps

Built counts working implementations, including the five below. This classification does not confer production, device or integration acceptance. See [delivery evidence](FINAL_DELIVERY_STATUS.md) and [screen checks](UX_AUDIT.md). The following table records the individual disposition of all previously partial IDs.

| ID | Evidence or remaining work |
|---|---|
| **F-001** | Built. Chromium release test observed active playback, nonempty paused next buffer and playback after navigation on the existing restricted installation. Covering the player now pauses it. Native clipQueue checks do not prove device decoding. |
| **F-003** | Built. discover.spec exercises confirmation and cancellation. workflows.spec swipes on an opted-in account and checks one POST, one application and immediate match. Server rechecks saved consent. |
| **F-005** | Partial. Ranking uses candidate preferences, recent public signals and consented saved-job and application history. It varies employers among equally relevant vacancies. Reset starts a fresh learning window and preserves bookmarks and applications. Watch time and a separate disinterest signal remain open. |
| **F-025** | Partial. Synthetic linking, consent and revocation passed in isolation. Real Apple and Google callbacks remain open. |
| **F-028** | Partial. Real 91-second clip rejected in FFmpeg validation. Added preflight and owner preview. Protected upload and playback on devices still open. |
| **F-036** | Partial. Badge and revocation fixture only. Real verification vendor and privacy review open. |
| **F-046** | Built. Both interest paths exercised with real local accounts. Anonymous acceptance opens the conversation with disclosure locked. The employer receives an empty snapshot until consent. Reduced-motion styling applies to the match. |
| **F-055** | Partial. Scheduled interviews export calendar files on web and share them on Android and iOS, with a stable event identifier. Web can export one confirmed event. The API rechecks participation and returns the same calendar UID as the full export. External calendar authorization and duplicate reconciliation remain open. |
| **F-057** | Partial. Verify token rotation, opt-out and delivery over real push channels. |
| **F-063** | Partial. Company locations are supported. Individual office access grants remain incomplete. |
| **F-071** | Partial. Added size feedback and worker checks for 181-second clips. The private production scanner accepted a clean file and rejected the standard antivirus test file. End-to-end gallery upload and storage acceptance remain open. |
| **F-073** | Partial. Verify interactive editing, preview, export and original preservation on devices. |
| **F-078** | Partial. Validate licensed inputs, provider output review and approval on a configured provider. |
| **F-079** | Partial. Renderer tests cover templates. End-to-end customization and export acceptance still open. |
| **F-091** | Partial. Tenant scope and fixture checks only. Live recommendation explanations and review remain open. |
| **F-097** | Partial. Connector retry tests do not establish live ATS delivery. |
| **F-101** | Built. Both clients use the server comparison filter. Only public ads matching title, period, currency and employment type appear. Suppress comparison unless at least two distinct employers occur in the returned offers. No personal compensation or market estimates. |
| **F-105** | Built. Direct and reviewed capacity tests plus paired browser request, confirmation, schedule and cancellation. Private booking history now supports cancellation when a listing becomes unavailable. |
| **F-106** | Partial. Moderated room provider admission and removal need real sessions. |
| **F-107** | Partial. Confirm booth permissions and live fair sessions with the provider. |
| **F-112** | Partial. PDF access is distinct from a signed contract. Verify the provider and physical sharing. |
| **F-118** | Partial. Verify real boost activation, expiration and reversal. |
| **F-119** | Partial. Verify paid employer renewal, cancellation and failed invoices. |
| **F-120** | Partial. Confirm one posting per payment and refunded posting handling. |
| **F-123** | Partial. Verify entitlement changes on live premium company profiles. |
| **F-124** | Partial. Verify candidate purchase, restore and revocation. |
| **F-126** | Partial. Verify metering and refunds against actual paid AI entitlements. |
| **F-127** | Partial. Employers can reach the video-production workflow from signed native builds and web when commercial terms are enabled. Delivered clips now play in the owner's private web panel through the existing media permissions. Verify real quote approval, fulfilment and delivery with the operator. |
| **F-134** | Partial. Quarantine and appeal paths exist. The production scanner passed the isolated clean and standard-test probes without a public port. Live moderation decisions and public-policy cutover remain open. |
| **F-136** | Partial. The scoped ledger exposes recorded dates and amounts, and the web statement shows EUR and CHF totals per invoice. Verify authorized live invoices, receipts, failed payment recovery and cancellations. |
| **F-139** | Partial. Web language selection now carries across legal, support and account deletion pages. Chromium verified both languages and selection persistence. Remaining localized screens need full coverage. |
| **F-140** | Partial. Expo exports and prebuild are insufficient for shared device acceptance. |

## Demo-mode closure
F-036, F-118/119/120/123/124/126/136 now use isolated, clearly labeled simulated identity review and commerce. Built means the requested demonstration workflow, not genuine verification, paid entitlements, or store/device acceptance. Previous provider acceptance notes remain historical.

## Final requirements · current release disposition

The 19 entries below supersede their earlier follow-up notes. The eight demo IDs above remain demo-ready. The other existing built IDs retain their engineering status and prior acceptance evidence. The table does not infer a production rollout or device result from development tests.

| Requirement | Implemented | Release or acceptance condition |
|---|---|---|
| **F-005** | All 18 approved ranking inputs, scoped feedback and reset, bilingual matching explanations | Observe ranking on the deployed feed |
| **F-025** | Google and Apple subject verification, browser and native sign-in, explicit account linking and single-use returns | Dedicated provider credentials and end-to-end account acceptance |
| **F-028** | Private upload, preview, attach, replace and revoke per application | Signed Android and iOS device verification |
| **F-055** | Private ICS exports and a revocable live subscription with stable appointment IDs | Verify at least one external calendar refresh and cancellation |
| **F-057** | Physical-device enrollment, scheduled Expo delivery, opt-out, invalidation and provider receipts | VideoJob Expo project, FCM and APNs credentials and physical-device receipt |
| **F-063** | Named vacancy offices, same-city isolation, revocation and legacy city fallbacks | Verify deployment migration 0032 |
| **F-071** | Native system gallery selection, editor preview and quarantined clip upload | Verify real gallery uploads on Android and iOS |
| **F-073** | Trim, framing, placement, mute, preview and independent export | Verify professional editor preview and output on signed devices |
| **F-078** | Multi-photo video composition with reviewed AI storyboard import, captions and private approval | Configure an approved AI model and exercise the real storyboard-to-video path |
| **F-079** | Customizable templates rendered into poster and video through shared FFmpeg export | Verify template appearance on both native platforms |
| **F-091** | Explainable recommendations for authorized recruiters, occupation matches and review evidence | Human review in production; no automatic hiring decision |
| **F-097** | Production ATS pull with company keys, candidate consent, stable upserts and revocation tombstones | Connect the employer's selected ATS to the published endpoint |
| **F-106** | VideoJob WebRTC broadcast, room admission, revocation and host moderation | Verify access from real devices and separate networks with VideoJob ICE/TURN configuration |
| **F-107** | Registered fair attendees can browse and join authorized booths, video sessions and Q&A | Verify a live fair with more than one exhibitor |
| **F-112** | Private versioned PDFs, country-scoped company templates, signing handoff link and signed callback evidence | Authorized signing service and approved contract use per jurisdiction |
| **F-127** | Request, quote, consent, operator upload, inspection and private delivery | Approved production-service terms, operator and actual fulfilment |
| **F-134** | Malware inspection, local bilingual OCR sampling and payment-solicitation holds, human appeal and readback | OCR is bounded to sampled frames. Full semantic coverage and production decision review are unverified |
| **F-139** | German and English controls and errors for the added workflows and persisted preference | Full multilingual acceptance across all pre-existing surfaces |
| **F-140** | Native vacancy management and the added candidate, recruitment, media and provider controls | Signed builds and device acceptance across the shared workflows |
