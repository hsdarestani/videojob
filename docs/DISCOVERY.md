# Discovery acceptance

Local SQLite development checks run with VJ_LOCAL=1 and Django test labels jobs.test_discovery and jobs.test_community. All 14 passed. Web TypeScript passed. Browser changes require integrated CI.

* F-007 adds separate versioned, reversible consent for in-app seven-day deadline reminders, linked to the saved vacancy in Community. No external delivery. See test_deadlines_opt_in_revoke_and_application and discover.spec.ts for folders.
* F-012/014/015 add approximate location on explicit browser request, review before submitting, a closed radius boundary with one millimetre tolerance, and a comparable currency and gross period requirement. No GPS storage in the profile. See map.spec.ts, test_radius_edge_and_comparable_salary and test_multiple_cities_and_nearest_first.
* F-109 ranks by active candidates' public likes over a rolling seven days and counts unique likers per eligible employer. No private counts. See test_popular_window_private_counts_and_eligibility.
* F-110 is an opt-in in-app daily list with live eligibility and revocation. See test_daily_digest_consent_explicit_interest_and_revocation. No outbound delivery.

These are development checks. Device, deployed browser and release acceptance remain separate.
