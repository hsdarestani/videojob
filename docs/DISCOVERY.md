# Discovery acceptance

Local SQLite development checks run with VJ_LOCAL=1 and Django test labels jobs.test_discovery and jobs.test_community. All 14 passed. Web TypeScript passed. Browser changes require integrated CI.

* F-007 adds separate versioned, reversible consent for in-app seven-day deadline reminders, linked to the saved vacancy in Community. No external delivery. See test_deadlines_opt_in_revoke_and_application and discover.spec.ts for folders.
* F-012/014/015 add approximate location on explicit browser request, review before submitting, a closed radius boundary with one millimetre tolerance, and a comparable currency and gross period requirement. No GPS storage in the profile. See map.spec.ts, test_radius_edge_and_comparable_salary and test_multiple_cities_and_nearest_first.
* F-109 ranks by active candidates' public likes over a rolling seven days and counts unique likers per eligible employer. No private counts. See test_popular_window_private_counts_and_eligibility.
* F-110 is an opt-in in-app daily list with live eligibility and revocation. See test_daily_digest_consent_explicit_interest_and_revocation. No outbound delivery.

These are development checks. Device, deployed browser and release acceptance remain separate.

## Private industry learning

F-005 now has a local Bayesian model for adult candidates who explicitly opt in under Privacy and sessions. The candidate's own eligible industry likes and skips update a symmetric prior for up to 30 days after each interaction. Revocation removes the ranking adjustment and a new grant starts fresh. This development weight is provisional. No external model, CV text, contact data or protected traits enter the estimator. This is partial. Watch duration, complete 18-signal evaluation, product weights and wider fairness acceptance remain open.

Nine local SQLite tests passed across jobs.test_discovery and Workflows.test_filters / test_signals, including test_industry_learning_opt_in_reset_and_identity_invariance. TypeScript passed. F-002 browser coverage extends discover.spec.ts through the final card and back, pending integrated execution.

## Sponsored video checks

F-118 / F-125 development only. With the local Stripe test gate enabled, the operator must set VJ_BOOST_PRICE to a test price identifier, VJ_BOOST_HOURS and VJ_SPONSOR_INTERVAL to enable owner checkout. The signed paid event must match the provider session bound to the order. Staff can pause campaigns in Operations. The web client opts into sponsorship labels. For You only moves a relevant approved video up within its existing organic window, once per interval, without duplicating listings. A desired occupation and either matching city or remote work are required. No activation on shared staging or live, no inferred commercial terms.

Seven tests passed across jobs.test_boosts and jobs.test_billing including test_paid_label_relevance_and_spacing with simulated checkout and signed fixture events. Web TypeScript passed. External provider and integrated device acceptance pending.
