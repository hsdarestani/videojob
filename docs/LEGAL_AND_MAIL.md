# Legal review and transactional mail

## Approved legal pages

The operator approved version **1.0**, published at [/terms](https://videojob.smarbiz.sbs/terms), [/privacy](https://videojob.smarbiz.sbs/privacy) and [/impressum](https://videojob.smarbiz.sbs/impressum). The German and English texts are in [legalContent.ts](../web/app/legalContent.ts). Initial registration records terms acceptance and privacy acknowledgment separately with the version and language. The same records can be renewed through authenticated account settings. Optional preferences, including application email updates, remain separate from acceptance of the terms.

The [company's legal notice](https://aplus-solution.de/impressum/), [commercial register entry](https://openregister.de/company/DE-HRB-M1201-128570) and [existing Smarbiz store listing](https://play.google.com/store/apps/details?id=de.aplussolution.smarbiz) corroborate the proposed operator's contact and company details. Confirm the operator and controller designation for VideoJob, the privacy contact, provider list and international transfers, retention schedule, and applicable dispute resolution information before setting `VJ_LEGAL_APPROVED_VERSION=1.0`. Confirm the country-specific employment, consumer, youth protection and paid-service terms against the actual launch configuration.

References for review: [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng), [German DDG §5](https://www.gesetze-im-internet.de/ddg/__5.html), [German VSBG §36](https://www.gesetze-im-internet.de/vsbg/__36.html), [Swiss FADP](https://www.fedlex.admin.ch/eli/cc/2022/491/en).

## Email setup

### Selected sender · Resend

Create a Resend Free account and add the sending domain `mail.videojob.smarbiz.sbs`. Publish the domain verification records Resend supplies in the existing `smarbiz.sbs` DNS zone. Create a Sending access API key restricted to that subdomain. The Free plan allows 100 messages per day and 3,000 per month. [Resend pricing](https://resend.com/pricing?product=transactional) · [SMTP configuration](https://resend.com/changelog/smtp-service)

| Protected setting | Value |
|---|---|
| `VJ_EMAIL_HOST` | `smtp.resend.com` |
| `VJ_EMAIL_PORT` | `465` |
| `VJ_EMAIL_SECURITY` | `ssl` |
| `VJ_EMAIL_USER` | `resend` |
| `VJ_EMAIL_PASSWORD` | Domain-scoped Resend Sending access API key |
| `VJ_EMAIL_FROM` | `noreply@mail.videojob.smarbiz.sbs` |
| `VJ_EMAIL_TEST_TO` | Authorized mailbox for the isolated transport probe |

Configure the key and probe recipient in the protected [BeOnMeet deployment environment](https://github.com/hsdarestani/beonmeet/settings/environments). The [SMTP probe](https://github.com/hsdarestani/beonmeet/actions/runs/49247652959) uses the network configuration of the public worker and an ephemeral container. It sends a single message when both inputs are configured. After receipt and sender alignment are verified, configure the existing VideoJob deployment and test the verification and reset routes before opening signup. Keep `VJ_BOOST_PRICE` unset for the ads-free mobile launch.

### Prior sender discovery

- The VideoJob installation had no configured SMTP sender. Publisher's Reimflow workflow uses separately scoped `REIMFLOW_SMTP_*` entries. No VideoJob-specific permission or credential for that account was found.
- Public DNS for `smarbiz.sbs` lists Cloudflare nameservers and returned no MX or SPF answer and no DMARC record at `_dmarc.smarbiz.sbs`. The STRATO selector checked was absent. The approved provider's actual DKIM selector and an authenticated delivery are required to verify DKIM and DMARC alignment. [Cloudflare dashboard](https://dash.cloudflare.com/)
- The published company domain `aplus-solution.de` has STRATO inbound MX, SPF delegated to STRATO and DMARC `p=reject`. An included VideoJob-only mailbox on the existing company mail plan is the first fallback if Smarbiz has no included sender. Mailbox entitlement and actual DKIM alignment are still unverified. [STRATO customer login](https://www.strato.de/apps/CustomerService)
- If an existing plan includes an isolated mailbox or verified sender, add a credential dedicated to VideoJob. `noreply@smarbiz.sbs` is the proposed address, subject to provider verification and DNS setup. If this domain cannot use an included service, an isolated sender on an already authenticated company domain can be used after the owner confirms the sender. [STRATO mail setup](https://www.strato.de/faq/mail/wichtige-fragen-und-antworten-zur-e-mail-einrichtung-und-verwendung-bei-strato/)
- The protected VideoJob environment reads `VJ_EMAIL_HOST`, `VJ_EMAIL_PORT`, `VJ_EMAIL_SECURITY`, `VJ_EMAIL_USER`, `VJ_EMAIL_PASSWORD` and `VJ_EMAIL_FROM`. Use the provider's submission settings. For STRATO, its mailbox setup uses port 465 with `ssl`, while an authorized server-side relay uses port 587 with `starttls`. Store the credential in the protected environment rather than in source or a deployment log. The worker must be allowed to connect to the approved submission endpoint. [STRATO ports and security](https://www.strato.de/faq/mail/e-mailserver-adressen-ports-ssl-tls/)
- Publish SPF and DKIM values supplied by the approved provider and review DMARC policy with the domain owner before changing it. Then deliver verification, reset and one opted-in application update to an authorized mailbox and confirm `spf=pass`, `dkim=pass`, and `dmarc=pass` in the received authentication headers. [STRATO DKIM](https://www.strato.de/faq/mail/wie-kann-ich-fuer-meine-domain-die-dkim-einstellungen-aendern/) · [STRATO DMARC](https://www.strato.de/faq/hosting/DMARC-Policy/)

Public signup remains disabled pending an authorized transactional sender and successful verification, reset and application update deliveries. The verified enrollment link is time-limited, and password reset revokes native sessions. Application email updates are opt-in, rate-limited, and omit employer, vacancy, status and document details.

## Deploying the approved configuration

Build the web image with `--build-arg NEXT_PUBLIC_SANDBOX=0` for the public release. Build with the default value for the preview. From the existing protected host runner, `bash stage.sh <revision> public` applies `public.yml` to the same deployment. The installer checks the web image mode, starts the private scanner, validates the public prerequisites and skips demo seeding. Subsequent rollouts retain the successful deployment mode. A public installation requires a public-compatible rollback image.

The public preflight requires the approved policy version, verified authenticated SMTP, healthy file scanning and retired synthetic accounts and listings. Leave demo data and the registration flag as they are until the operator, policy, authorized sender and mailbox readback have been confirmed. The review contact can use the existing protected deployment and store account interfaces to supply these values.

Run the public configuration's `python manage.py retire_preview` as a dry run before the cutover. Once the public configuration passes the legal, mail and scanner prerequisites, drain the preview API and run `retire_preview --apply` in that configuration. The command deactivates the expiring preview accounts and withdraws their listings without deleting their records. Dedicated store reviewer accounts and their isolated sample jobs remain available for review.

### Free-plan delivery protection

The application requires the verified sender marker, nonempty SMTP credentials and exactly
one encrypted submission mode at runtime, in both the API and worker. The marker must
not be set until the isolated transport probe and actual mailbox delivery are confirmed.
For the Resend SMTP host, the shared cache reserves at most 90 send attempts per UTC day
and 2,700 per UTC month, of which at most 20 per day are optional application notices.
Failed attempts count conservatively. Quota exhaustion cannot create a usable verification
link for an unsent message. This is a best-effort application safeguard: the provider's
Free-plan quota is authoritative across cache restarts, probes and other senders. Do not
enable paid overages. In-app notices remain available independently.
