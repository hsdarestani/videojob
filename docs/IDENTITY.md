# Local identity acceptance

F-024 remains the enrollment prerequisite. F-025 and F-036 are synthetic exercises only. The server requires VJ_LOCAL=1, VJ_SANDBOX unset and an independent random VJ_IDENTITY_FIXTURE_KEY of at least 32 characters. Set NEXT_PUBLIC_IDENTITY_FIXTURE=1 only in a local web build. Shared staging cannot use this issuer. Keep the fixture database disposable and private.

1. Sign in as a synthetic adult candidate and open Local identity test in Account. Choose Apple or Google and confirm the account password.
2. Run `python manage.py fixture_proof apple demo-subject CHALLENGE` in the same local backend environment. Substitute the selected provider and displayed challenge. Return the proof and password within three minutes. Each subject can belong to one account per provider. Sign out and repeat the challenge with the same provider and subject on the sign-in screen. Unlink with the account password.
3. Opt into review. A separate local staff reviewer with change permission verifies pending records or revokes the badge in Identity checks. Refresh the account status or reopen the recruiter deck. Only visible, eligible profiles display a synthetic badge. Withdrawing consent revokes it.

`VJ_LOCAL=1 python manage.py test jobs.test_federation` passed three SQLite tests for both providers, session binding, replay, conflicting users, password checks, unlink, consent, anonymous cards, review, revocation, CSRF and environment gates. Web TypeScript passed. No provider or device acceptance.

Real account enrollment with Apple or Google still requires the live authorization code exchange, registered redirect URLs, client credentials, issuer key validation, approved consent, recovery and account lifecycle handling. Real identity processing requires an approved verification provider, evidence and retention policy, authenticated results and revocation. Never enable the test issuer to substitute for these.

Chromium mobile viewport passed web/tests/federation.spec.ts locally with synthetic Apple link, signed session login, withdrawal and unlink. Run with NEXT_PUBLIC_IDENTITY_FIXTURE=1, VJ_LOCAL=1 and the same ephemeral VJ_IDENTITY_FIXTURE_KEY in the local backend and Playwright runner. The runner needs the backend virtual environment on PATH.
