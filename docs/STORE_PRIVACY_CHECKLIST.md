# VideoJob store privacy completion checklist

Scope: Android release 81 / build 5 at `a33be53fb350b98d4d40615dcafcae19e444466e`; iOS release 82 / build 6 at `1920ed996448814cb716ec3d5929a1a5464672a0`. Their native application data paths match (the intervening native diff is the iOS Expo video compatibility patch and configuration). Evaluate the intended public mode, not only the isolated reviewer accounts. This is source evidence for console entries, **not** a published privacy declaration.

- [Apple data definitions](https://developer.apple.com/app-store/app-privacy-details/) and [publication procedure](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/).
- [Google Data Safety definitions and exceptions](https://support.google.com/googleplay/android-developer/answer/10787469).
- Approved [privacy policy](https://videojob.smarbiz.sbs/privacy), [account/data deletion](https://videojob.smarbiz.sbs/account-deletion).

## Apple privacy entries to review and publish

The official binary uses the VideoJob HTTPS origin. The native dependencies are Expo/React Native; there is no advertising SDK, third-party analytics SDK or active advertising/marketing feature in the release configuration. The following stored categories are linked to an authenticated account (including private or anonymous applications) and not used for cross-company advertising tracking.

| Console data type | Retained source and purpose |
| --- | --- |
| Name, email address, phone number | Email is required for account ownership; optional personal name/phone are stored in profile preferences. App functionality, account/security and explicitly initiated application/contact. |
| Coarse location | Manually entered profile city and desired cities are retained; used for matching, so app functionality and product personalization. |
| User ID | Account ID joins profiles, applications, consent, and sessions; app functionality. |
| Photos or videos | Optional user-supplied candidate and employer images, clips and derivatives; app functionality. |
| Emails or text messages | Private in-app communication and application notes; app functionality. |
| Other user content | User-entered CV, documents, qualifications, applications, reviews, support messages and interview/contract workflow content; app functionality. Salary preference is an expectation, not a request for actual income or payment account information. |
| Other data types | Required age band/role, optional work and location preferences, visibility and consent; app functionality; preferences also personalize recommendations. |
| Product interaction | Saved jobs, applications, likes, skips, view/play signals and follow actions; app functionality, product personalization (consented learning) and analytics (aggregated employer views). |
| Customer support | Support tickets and associated responses are retained in account scope; app functionality. |

Check the console's device identifier category against the per-login opaque native session token/digest (`Device` model); it is an account/device session credential rather than a hardware ID or advertising identifier. Do not infer diagnostic, contact-book, precise GPS, health, payment, or tracking collection from mere SDK capability. Native radius-search coordinates and keywords are provided to the server to filter results; verified production access logging is disabled, and the search does not persist these inputs as history. Reassess this distinction if logging changes. Any partner processing must be checked before publication (including the configured host and selected mail processor once activated). Do not claim a data type is unlinked merely because an employer sees an anonymous profile.

Source files: [native app](../mobile/App.tsx), [native core](../mobile/core.ts), [dependencies](../mobile/package.json), [native configuration](../mobile/app.config.js), [identity](../backend/jobs/identity.py), [stored models](../backend/jobs/models.py), [profile/schema](../backend/jobs/serializers.py), [media](../backend/jobs/media.py), [recruiter scope](../backend/jobs/recruitment.py), [analytics](../backend/jobs/insights.py), [production query logging evidence](https://github.com/hsdarestani/beonmeet/actions/runs/49258964576).

## Google Play draft: remaining mandatory entries

The prior draft's already saved category answers are recorded in [FINAL_DELIVERY_STATUS.md](FINAL_DELIVERY_STATUS.md). Required account IDs and age/role entries were not saved.

- **User IDs:** collected, required, non-ephemeral; app functionality, account management and fraud prevention/security. The account and associated data can be deleted subject to the corporate ownership and statutory record contexts explained on the deletion page.
- **Other personal information:** age band and role are required for eligibility and permissions; non-ephemeral, app functionality and account management. Other optional professional qualifications/preferences and user-entered data must be assessed by type; do not mark all personal information optional. Preference-based matching is personalization.
- **Sharing:** apply the user-initiated disclosure exception only to an explicit, expected action. A named application or deliberate message/document grant differs from ongoing visibility of a candidate's elected visible profile. Employers are independent controllers of received applications; the host and the dedicated mail processor process on behalf of the operator. Verify each sharing answer against that specific flow before saving; do not infer "not shared" for all categories.
- **Security:** encrypted transport over HTTPS; the account/data deletion URL above and secured in-app settings. No raw payment details or direct payment processing for the disabled monetization launch.
- IARC questionnaire/certificate is already complete per the prior handover; verify remaining consent prompts only, without repeating rating work. Trader status is an account-owner declaration; do not assume it from the organization name.

## Submission continuation

App Store Connect and Google Play Console require authenticated account access. Publish the Apple App Privacy page, then run the existing Publisher `videojob-submit-ios-1-0.yml` on `ops/videojob-internal-20261213` or submit the same attached build through the console. Preserve Apple manual release. Finalize Google policy forms and submit the existing build 5 draft for review. Read back the actual review statuses. Keep release/public registration disabled until the authenticated Resend sender is verified; do not rebuild or replace screenshots for these metadata changes.
