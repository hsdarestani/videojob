# Private image evidence

F-027 and F-062 use the existing development-only quarantine and worker. Candidate photos are optional per named application, absent by default and separate from PDF documents. Company owners attach approved logos in the description form. Only the JPEG derivative is served, after a fresh access check. Approval is owner consent following scanning and decoding. No operator visual review is implied. F-032 now has explicit certificate upload and attachment controls too.

Local SQLite with FFmpeg, mocked scanner and direct task dispatch passed jobs.test_media.MediaAccess.test_explicit_photo_grant and test_owner_logo and jobs.test_media.MediaWorker.test_image_type_confusion. Covered PNG conversion, invalid bytes, denial before sharing, anonymous masking, recruiter isolation, detachment, owner restriction, company block and logo revocation. TypeScript noEmit and OpenAPI validation passed. Browser, native, real scanner and staging acceptance remain open. No staging upload gate changed.

## Trim and template rendering

F-071, F-073, F-078, F-079 use a local browser preview with an explicit rights and review checkbox, then send a new file to the private worker. A reviewed AI storyboard can seed an editable title. The worker renders either one image with text or a trimmed clip, and burns the selected design into both HLS renditions. This is deterministic rendering with optional AI-assisted copy. No generative video provider or third-party rights verification is active.

All 13 jobs.test_media tests passed locally on SQLite, including MediaAccess.test_edited_video_exports. With synthetic PNG and MP4 inputs, a mocked scanner and direct task dispatch, the test verifies the approval gate, source integrity, duration, actual accent pixels decoded from the exported stream, and pre-publication denial. TypeScript noEmit and OpenAPI validation passed. Real provider, native and deployed worker acceptance remain pending.
