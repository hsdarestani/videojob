# Staging operations and security

## Service boundary

Only the VideoJob staging stack is authorized on the shared machine. Use the existing BeOnMeet GitHub runner connection and its protected approvals. Keep the host identity pinned and secrets scoped to that runner. Never grant the web or API container a host socket. Never print effective Compose configuration, cookies, DB URLs, host identity material or request bodies. Restrict operator access. The administrative route is blocked on the public proxy.

The dedicated Compose project is videojob-staging. Its private network contains a separate PostGIS 16 cluster, an ephemeral Redis instance and the worker. Only the API bridges to the web network. The front ports bind to loopback. Each container has a PID limit, bounded logs, memory and CPU quotas. API, worker and web run as non-root with read-only root filesystems. PostgreSQL uses a non-superuser application account with a separate schema. Storage currently uses isolated local volumes. Neither volume encryption nor a separate database migration role has been verified.

| Service | RAM limit in MiB | CPU ceiling |
|---|---:|---:|
| Database | 512 | 0.45 |
| Redis | 96 | 0.10 |
| ASGI | 384 | 0.45 |
| Media worker | 512 | 0.50 |
| Next.js | 320 | 0.35 |

The aggregate ceiling is 1,824 MiB and 1.85 CPUs. Keep one worker slot. Idle observations do not establish peak capacity. Observe a full BeOnMeet recording load before opening real video traffic. No customer-facing production rollout is approved.

## Release and rollback

1. Confirm the exact revision passed CI. Record the current revision, DNS, HTTP health, worker counts, load and free memory and disk. Stop if the previous revision changed, other workloads are impaired, available memory is under 8 GiB, disk is under 30 GiB or one-minute load exceeds 4. Do not reclaim another project's resources.
2. Build both Docker images on an external Actions runner. Pin the source commit, tag both images with that SHA, save a compressed stream and checksum it along with stage.sh, init-db.sh and compose.yml. Transfer only the release files with the existing authenticated host connection to a fresh revision directory under /opt/videojob-staging/releases. Verify checksums. Set init-db.sh readable inside the database mount. No secrets belong in these files.
3. Review migration plans and rehearse recovery first. Only additive schema changes are supported by this rollback path. Require separate approval for destructive or incompatible operations. Run bash stage.sh with the verified SHA under the release lock. The installer uses a private host environment file, checks capacity again, leaves persistent volumes in place and runs migrations before switching application containers.
4. Verify all five containers, both loopback probes, external TLS, media playback, isolated application and match, data visibility, worker state, certificate expiry, cleanup timer and existing services. Confirm a staging-only server name. The proxy uses dedicated ACME webroot validation and graceful reload. Leave other host routes, certificates and workloads unchanged.
5. For application failure, stage.sh uses the prior current revision on a failed readiness check. For later regressions, take the same lock, verify the previous SHA and local images, export RELEASE from the previous marker and run the following from the stack root. Update current only after successful probes. For the first release with no rollback candidate, suspend the staging route and stop its application containers only.

```bash
docker compose --env-file .env -p videojob-staging -f "releases/$RELEASE/compose.yml" up -d --no-deps --wait api web worker
```

Never use global prune, global restarts or volume removal. Do not reverse database migrations automatically. If data recovery is necessary, first restore into an isolated cluster, compare counts, visibility, roles and media metadata and obtain explicit authority before replacing live state.

## Monitoring

Use ops/monitor.sh to log structured local checks with syslog severity err for failure. Inspect journal entries tagged videojob-staging. The staging-health workflow checks the external URL and runs the browser scenario on manual or workflow-change runs. Scheduled GitHub checks require the workflow to be on the default branch. Configure a reviewed notification destination and test delivery before relying on alerts. Limit logs to aggregate operational metrics. Full request tracing, saturation history, paging and queue-age alarms remain outstanding.

## Backup and recovery

The staging DB is ephemeral test data. The staging drill streamed a custom-format dump through authenticated encryption and an isolated restore with disposable keys. It produced no durable recovery point. The separate local age rehearsal with synthetic data is reproducible with ops/rehearse.py, pyrage and an isolated loopback PostgreSQL instance populated with three jobs in schema vj. Do not use that script with live data.

The Smarbiz-compatible capture adapter in ops/backup.py requires a private spool, scoped PG credentials, pg_dump, an age executable and an owner-approved public recipient. It uses a single encrypted part and a SHA-256 manifest. The alternate recovery target is in Smarbiz-Backup PR 3. Do not copy the recovery identity to the host. Enroll delivery only after destination, retention, archive sizing, least-privilege read access, timers and media backup are approved. Confirm completed remote receipt and independent freshness checks, restore a downloaded encrypted archive offline and verify application-level behavior before marking protection. Media objects and historical schema changes require a separate recovery plan.

## Before admitting real users

- Establish email and phone ownership, password recovery, account takeover controls, verified business identity and authority evidence. Review per-office authorization, audit integrity, impersonation and support visibility. The default framework admin is development-only.
- Complete an age-assurance and youth-protection design. Test profile blocking, document removal, deletion and retention across all data stores. No production minors or candidate data in this sandbox. Untrusted files must stay disabled until a real scan service and decoder isolation are verified.
- Qualify status and contract permissions, notification consent, export restrictions, employee feedback and anonymous-message rules. Test websocket reauthorization and mobile session revocation. Include accessible error messages, captions, keyboard shortcuts and both language variants.
- Obtain qualified review for DACH employment, privacy, processor contracts, cross-border transfers, retention, AI oversight, discrimination, youth protection and country-specific electronic signature flows. No compliance determination is made.

## Controlled mailbox verification

Run bash ops/test-mail.sh after the web build with local ports 8000 and 3000 available. The test creates a private temporary SQLite DB and file outbox, runs the task eagerly, tests registration, password replacement, web session revocation and sign-in, then removes its own temporary directory. Never expose the outbox or log link fragments.

The public sandbox denies both identity endpoints regardless of configuration. The legacy direct registration flow requires VJ_LOCAL=1 and disabled email links. For a separately approved restricted environment only, API and worker need a shared Redis cache, matching secrets, VJ_IDENTITY_ORIGIN (canonical HTTPS origin), VJ_IDENTITY_RECIPIENTS (comma-separated approved test addresses), VJ_EMAIL_HOST, VJ_EMAIL_PORT, VJ_EMAIL_USER, VJ_EMAIL_PASSWORD and VJ_EMAIL_FROM. Use a mail-authorized worker separate from untrusted processing before any external test. Require STARTTLS. Account creation happens after ownership proof and confirmation of role, age band, password and consent. Verification keys expire from cache after 30 minutes and reset tokens become invalid on password change. Redis loss invalidates enrollment links. Check delivery failures and retries before relying on mail. Do not enable external delivery or grant outbound access to the staging worker.
