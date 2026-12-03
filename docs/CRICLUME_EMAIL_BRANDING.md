# CricLume transactional email branding

Public support and sales-contact actions are temporarily paused. Legal/privacy contact information remains available. Account invitations, sign-in links, email verification and security notifications must continue working.

## Deployment checklist (operator review required)

The templates in `supabase/templates/` are reviewable source files. The hosted authentication and email provider settings are separate; merging these files does not certify a live template update. Use the existing CricLume project reference in `supabase/config.toml`; do not create a replacement project.

- Set the Auth Site URL to `https://criclume.com` and verify the allowed redirect URLs for the branded workspace, umpire, camera, director, check-scoring and sponsor-desk routes. Preserve authorised local testing where needed.
- In Authentication > Email Templates, apply the HTML and subject for each corresponding auth flow. Preserve `{{ .ConfirmationURL }}` in link emails and `{{ .Token }}` in reauthentication emails. Review existing security-notification templates as well.
- Use a verified CricLume sender display name and domain with the approved transactional SMTP provider. Review SPF, DKIM, DMARC and sender/return-path configuration. Do not expose SMTP credentials in browser code.
- Review provider-controlled email templates for reminders, invitations, availability, selections and other notifications. Check their subjects, sender, body, footer and links.
- Review any hosting-injected branding and Google OAuth consent-screen branding separately. Keep the current authentication integration intact until the replacement is verified.
- Send authorised test emails to test accounts only. Confirm displayed sender/brand, domain, link destinations, one-time use, expiry and successful authentication on the main site. No live emails are sent by this source change.

## Subjects and source files

| Auth flow | Subject | File |
|---|---|---|
| invite | CricLume — your club invitation | `supabase/templates/invite.html` |
| confirmation | CricLume — confirm your email | `supabase/templates/confirmation.html` |
| magic_link | CricLume — your secure sign-in link | `supabase/templates/magic_link.html` |
| recovery | CricLume — reset your password | `supabase/templates/recovery.html` |
| email_change | CricLume — confirm your email change | `supabase/templates/email_change.html` |
| reauthentication | CricLume — your verification code | `supabase/templates/reauthentication.html` |

Reference: https://supabase.com/docs/guides/auth/auth-email-templates
