# Recruiter review evidence

F-091 has a synthetic local TF-IDF review aid under Applications → Team review and templates. It explains overlap between submitted skills/profession and the vacancy using a narrow vocabulary. It never ranks people, changes status or calls external AI. Broader AI recommendations, relevance/fairness evaluation, processing authority and production activation remain pending.

F-097 uses a local receiver. Owners enable and manually sync from the same panel and disconnect with test record deletion on the company vacancies dashboard. The receiver deduplicates company-scoped pseudonyms and upserts status per application. No files, contact details or private annotations enter the envelope. Only development and synthetic staging pairs may use it. A contracted provider, live transport, revocation/deletion policy and provider acceptance remain open.

SQLite with VJ_LOCAL=1 passed all six jobs.test_ats tests including test_advice_scope, test_connector_disabled and test_connector_retry (lost receipt, repeated sync, status update, second vacancy, block and purge). Web TypeScript passed. web/tests/team.spec.ts includes a browser check of the suggestion and stable receipt. No native or production acceptance implied.
