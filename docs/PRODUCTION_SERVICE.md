# F-127 synthetic production orders

Enable VJ_LOCAL=1 and VJ_PRODUCTION_FIXTURE=1 with NEXT_PUBLIC_PRODUCTION_FIXTURE=1 on a disposable local environment only. The shared demo is excluded. No charge, provider or default price.

An approved company owner opens Video production under their account and requests a quote. A separate authorized staff user opens Production requests in Django admin, enters the complete synthetic quote, and saves once. The owner refreshes, reviews and confirms that exact quote or cancels before acceptance. After consent, the staff user supplies the UUID of their approved, unpublished job video. Delivery transfers ownership to the requester and removes publication approval. The requester can preview the thumbnail and review the asset through the existing media workflow. Deleted assets leave delivery receipts.

Two SQLite tests in jobs.test_production passed, including Django admin quote and delivery, stale quote, premature delivery, replay, tenant scope, cancellation and ownership transfer. Web typechecked. Browser playback, native, real fulfillment terms, legal consent and pricing remain unaccepted.
