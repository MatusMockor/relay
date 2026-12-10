# Google OAuth: production and verification

How to move Gmail sign-in out of the "Testing" publishing status and how to get the app verified by Google. The Google Cloud Console steps need someone with access to the project (owner, or a role that can edit the OAuth configuration and verify the domain).

## Where we stand

| Publishing status         | Who can sign in                                                | Refresh token                                  | Consent screen                         |
| ------------------------- | -------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------- |
| Testing (External)        | listed test users only (max 100)                               | expires after 7 days                           | "Google hasn't verified this app" step |
| In production, unverified | anyone, until 100 new users have passed the unverified warning | tokens issued from now on do not expire weekly | "Google hasn't verified this app" step |
| In production, verified   | anyone                                                         | does not expire weekly                         | normal, with the verified app name     |

The 100 users cap in production is a lifetime quota of the project, separate from the test users list. Google account or Workspace admin settings can still block sign-in for some users.

`https://mail.google.com/` is a restricted scope. Verification of a restricted scope needs a verified domain, a homepage, a privacy policy, a scope justification and a demo video. Google also requires a third-party security assessment (CASA), renewed yearly, when the restricted data can be accessed from or through a server (stored on it or transmitted through it). Google reviews the app's actual data flows and decides whether that applies.

Verification and the security assessment apply to a whole Google Cloud project, not to one OAuth client.

## Scope decision: the scope Google will approve for IMAP (option 1 chosen)

`https://mail.google.com/` is the only scope that gives IMAP and SMTP access, so Relay cannot sign in to Gmail over IMAP with anything narrower. Google's approval rules are stricter than that technical need:

- The IMAP/SMTP OAuth guide says the app must show full use of `https://mail.google.com/` to qualify for approval.
- Google's scope guidance says IMAP apps should request it only if they also need to delete threads and messages immediately and permanently, bypassing Trash. Apps that do not should migrate to the Gmail API with narrower scopes.

The iPhone app can permanently delete a thread in Trash or Spam: the **Vymazať natrvalo** ("Delete forever") button in the Kôš (Trash) and Spam folders, after a confirmation (`local.threads.deleteForever`, scoped `UID EXPUNGE`, Gmail permanence verified by X-GM-MSGID). Option 1 below is the chosen path. Google still decides whether deleting from Trash or Spam satisfies the "bypassing Trash" wording; a working demo shows the feature, approval stays Google's decision. The options were:

1. Ship the "delete forever" action in Trash and Spam on iPhone and show it in the demo video, then submit on IMAP. Chosen and shipped.
2. Submit as is and argue that a full IMAP mail client needs the scope. Rejection is likely given the wording above.
3. Move Gmail accounts from IMAP/SMTP to the Gmail API with narrower scopes (`gmail.modify`, `gmail.send`). Large change in mail-core: a new provider adapter for sync, actions and sending.

Option 1 is decided; options 2 and 3 are kept only as the fallback if Google rejects it. The decision does not block publishing the consent screen as unverified (100 new users cap).

## Recommended setup: a separate project for the iPhone app

The desktop project also serves the optional self-hosted sync server (`GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` must be the desktop client, and the server stores the mail credentials), and desktop AI features send mail content to the user's own Claude Code or Codex. The server makes a security assessment likely. The AI transfer needs its own Limited Use answer: Google forbids transferring the data for training generalized models, and whether Anthropic or OpenAI train on it depends on the user's account settings with them, which Relay does not check.

The iPhone app has none of that: local mode only, no server, no AI, scopes `https://mail.google.com/ openid email`. A separate project that holds only the iPhone client keeps those questions out of its review and gives the strongest case that no security assessment is needed.

## Steps in Google Cloud Console

1. Create a project, e.g. `Relay iPhone`.
2. APIs & Services, Library: enable the **Gmail API**. That makes `https://mail.google.com/` appear in the scope picker on the Data Access page (it can also be entered manually). The app itself uses IMAP/SMTP with XOAUTH2.
3. Google Auth Platform, Branding:
   - App name: `Relay`
   - User support email: the signed-in account or a Google Group you manage (the dropdown offers only those). `info@codevo.app` if it is one of them.
   - Developer contact: `info@codevo.app`
   - Logo: the Relay app icon (changing the logo later restarts brand verification)
   - Home page: `https://relay.codevo.app/en`
   - Privacy policy: `https://relay.codevo.app/en/privacy`
   - Terms of service: `https://relay.codevo.app/en/terms`
   - Authorized domain: `codevo.app` (verify it in Google Search Console as a project owner or editor)
4. Audience: user type **External**.
5. Data Access: add `https://mail.google.com/`, `openid`, `.../auth/userinfo.email`. Nothing else.
6. Clients, Create client: type **iOS**, bundle ID `sk.relay.mobile`. No client secret exists for iOS clients; the app uses PKCE.
7. Build the app with the new client ID in the build environment:
   ```sh
   export RELAY_GOOGLE_IOS_CLIENT_ID='123456789012-abcdefghijklmnop.apps.googleusercontent.com'
   ```
   `app.config.ts` refuses a value that does not have the shape of an iOS client ID. Without the variable the Gmail button still shows, but sign-in ends with a configuration error.
8. Audience, **Publish app**. From now on anyone can sign in (100 new users cap until verified) and newly issued refresh tokens no longer expire after 7 days. Accounts signed in during Testing need one more sign-in.
9. Run the device checklists from #183 and #184 on an iPhone with this build.
10. When the app should go past 100 users, open Verification Center and submit with the texts below.

## Before submitting for verification

- The homepage `relay.codevo.app` and the terms of service at `https://relay.codevo.app/en/terms` must describe the iPhone app; reviewers check that the homepage matches the app that asks for access. The change is MatusMockor/codevo#3.
- The live privacy policy at `https://relay.codevo.app/en/privacy` must cover the iPhone app. The change is MatusMockor/codevo#2.
- Merge and deploy codevo#2 and codevo#3 together: the homepage links to the privacy policy, and both describe the iPhone app only once both are live. Check the live homepage, privacy policy and terms (SK and EN) before submitting.
- The scope decision above is made and shipped in the build the reviewer installs: option 1, **Vymazať natrvalo** in Kôš and Spam (MatusMockor/relay#193), together with **Do koša** to move a thread to Trash.
- The app must be installable by the reviewer (TestFlight public link or App Store).
- Release gate for delete forever on Gmail, checked by hand on a real Gmail account with the build that ships:
  - delete a thread from Trash and one from Spam, once with the Gmail IMAP setting "Auto-Expunge" on and once with it off;
  - check in the Gmail web client that the messages are gone from Trash, Spam and All Mail, also when All Mail is hidden from IMAP;
  - check that a message Gmail still holds is reported as not deleted.

## Texts for the verification form

### App description

> Relay is a mail client for iPhone. The user signs in with Google and Relay connects from the phone directly to Gmail over IMAP and SMTP to show, search, send and organize the user's mail. Mail data is stored on the user's device, in a local database and app files, and the OAuth tokens are stored in the iOS Keychain. The developer, codevo s.r.o., runs no servers that receive, store or process user mail, and the app sends no mail data to the developer or to any analytics, advertising or AI service.

### Justification for `https://mail.google.com/`

> Relay is a full mail client. It reads the user's Gmail mailbox over IMAP (messages, folders, labels, flags), marks threads as read when the user opens them, sends mail and replies over SMTP, lets the user archive threads, move them back to the inbox or to Trash, and permanently deletes threads in Trash or Spam immediately when the user chooses "Delete forever" (IMAP STORE \Deleted and UID EXPUNGE). Gmail IMAP and SMTP access with OAuth (XOAUTH2) requires the https://mail.google.com/ scope; no narrower scope grants IMAP and SMTP access. The data is used only to show and manage the user's own mail on the user's device.

### Justification for `openid` and `email`

> Used to identify which Google account was signed in, so the app can label the account with its email address and connect IMAP and SMTP as that user.

### Data handling and Limited Use

> All Google user data is processed and stored on the user's iPhone. Relay has no backend server: the phone connects directly to imap.gmail.com and smtp.gmail.com and to Google's OAuth endpoints. The only other connections happen at the user's request: mail the user sends is delivered to its recipients through Gmail, and images in a message are loaded from the hosts the message references only after the user chooses to load them for that message. No Google user data is transmitted to the developer, no analytics or crash reporting is included, the data is not used for advertising, is not sold, and is not used to develop, improve or train generalized AI or machine learning models. No human at codevo s.r.o. can read user data. Relay's use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.

### Security assessment

> We believe a security assessment does not apply: Google user data cannot be accessed from or through any server operated by us or by a third party, because there is no such server. The app is a client-side iPhone app that talks to Gmail's IMAP and SMTP servers and Google's OAuth endpoints. We are happy to answer questions or provide more detail about the architecture.

## Demo video script

Upload as an unlisted YouTube video, in English, 2 to 4 minutes, recorded on an iPhone (screen recording) with the build that uses the production client ID. Set the Google account language to English so the consent screen is in English.

1. Show the app icon and open Relay. Say that it is a local-only mail client by codevo s.r.o.
2. Tap Google sign-in and record the whole Google sheet as it appears, through the consent screen with the requested scopes. Do not cut this part. Add a caption with the OAuth client ID, so reviewers can match it to the project.
3. Grant access and return to the app. Show the inbox loading from Gmail.
4. Show each use of the scope: open an unread thread (read, marked as read), search, archive a thread with **Hotovo** and bring it back to the inbox (organize), write and send a reply (send). Show each change in Gmail on the web.
5. Show permanent deletion on a separate received thread that has no reply from this account, for example a newsletter (not the thread replied to in step 4: a reply in Sent is not in Trash, so it stays and search still finds it). Move that thread to Trash with **Do koša** ("Move to Trash"), open the folder picker and choose **Kôš** (Trash), open the thread, tap **Vymazať natrvalo** ("Delete forever") and confirm. Then show in Gmail on the web that the thread is neither in Trash nor found by a search. Add a caption that translates the Slovak labels.
6. Open Accounts, show the signed-in email address (`email` scope).
7. Remove the account in the app and say that this deletes its mail from the phone and the stored token. Show `myaccount.google.com/permissions` where the user can also revoke access at Google.
8. Mention that the app has no server, no AI and no analytics.

## After verification

- Keep the scope list unchanged. Adding a scope or changing the app name, logo or domains sends the app back to review.
- If Google required a security assessment, it has to be renewed yearly. Answer Google's emails at the developer contact address.
