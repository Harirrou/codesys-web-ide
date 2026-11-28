# Prompts for Claude in Chrome (and one for Claude Code)

Paste each prompt into the Claude browser extension, one at a time, in this order. Each one is
self-contained. Before starting, sign in to your Google account in Chrome.

Ground rules written into every prompt: Claude pauses so **you** sign in, accept terms, and type
any payment, tax, identity or password details yourself, and it asks before anything that
publishes, pays or deletes.

Fill in `[YOUR_CONTACT_EMAIL]` before pasting prompts 4 and 5.

---

## 1. Check the name is free

```
I am about to publish an Android app called "Pet Window" (a shared pet-care board with a
walk-weather check). Please check whether the name is already taken, and report back:

1. Search Google Play (play.google.com) for "Pet Window" and for "PetWindow". List any app whose
   name is the same or confusingly close, with its link and developer.
2. Search the USPTO trademark database (tmsearch.uspto.gov) for "PET WINDOW". List live marks in
   classes 9 or 42 (software and apps).
3. Search the EUIPO (euipo.europa.eu, eSearch plus) for "PET WINDOW", same classes.
4. Check whether the domains petwindow.app and petwindow.com are registered (a WHOIS lookup page
   is fine). Do not buy anything.

End with a one-line verdict: "looks free", "risky" or "taken", and why. Do not create accounts.
```

---

## 2. Set up Firebase (sync between phones)

```
Help me set up Firebase for my Android app. Work in the Firebase console
(https://console.firebase.google.com). Pause whenever I need to sign in or accept terms, and let me
do that myself. Ask me before any step that costs money or deletes anything.

1. Create a project named "petwindow". Turn Google Analytics OFF.
2. Add an Android app: package name exactly com.harirrou.petwindow, nickname "Pet Window".
   Leave the SHA-1 empty. Register it, then click the button to download google-services.json
   and tell me where Chrome saved it. Skip the rest of that wizard.
3. Build > Authentication > Get started > Sign-in method: enable "Anonymous" and save.
4. Build > Firestore Database > Create database: location "eur3 (europe-west)", production mode.
   Ask me to confirm the location before you click create: it can never be changed.
5. Firestore Database > Rules tab: replace everything in the editor with the rules below,
   exactly, then click Publish. Afterwards read the editor back and confirm it matches.

rules_version = '2';

// Fed Yet – who may read and write what.
//
// Layout
//   /homes/{homeId}                    one household
//   /homes/{homeId}/members/{uid}      people in it (role: owner | member | sitter)
//   /homes/{homeId}/pets/{petId}
//   /homes/{homeId}/needs/{needId}
//   /homes/{homeId}/days/{yyyy-mm-dd}  that day's logs, as one document
//   /homes/{homeId}/supplies/{id}
//   /invites/{code}                    join codes
//
// Principles
//   - Nothing in a home is visible to anyone who is not a member of it.
//   - You become a member only by creating the home, or by quoting a valid, unexpired invite.
//   - A sitter can read everything and tick tasks, but cannot change pets, schedules,
//     supplies or members, and loses access when the pass ends.
//   - Nobody can change their own role.

service cloud.firestore {
  match /databases/{database}/documents {

    function signedIn() {
      return request.auth != null;
    }

    function homePath(homeId) {
      return /databases/$(database)/documents/homes/$(homeId);
    }

    function memberPath(homeId) {
      return /databases/$(database)/documents/homes/$(homeId)/members/$(request.auth.uid);
    }

    function stillValid(member) {
      return !('expiresAt' in member) || member.expiresAt == null || member.expiresAt > request.time;
    }

    function isMember(homeId) {
      return signedIn() && exists(memberPath(homeId)) && stillValid(get(memberPath(homeId)).data);
    }

    function myRole(homeId) {
      return get(memberPath(homeId)).data.role;
    }

    function isOwner(homeId) {
      return isMember(homeId) && myRole(homeId) == 'owner';
    }

    // Owners and ordinary members. Not sitters.
    function canEdit(homeId) {
      return isMember(homeId) && myRole(homeId) in ['owner', 'member'];
    }

    function onlyChanges(fields) {
      return request.resource.data.diff(resource.data).affectedKeys().hasOnly(fields);
    }

    match /homes/{homeId} {
      // A home is created together with its creator's owner record, in one batch.
      allow create: if signedIn()
                    && request.resource.data.createdBy == request.auth.uid
                    && getAfter(memberPath(homeId)).data.role == 'owner';
      allow get: if isMember(homeId);
      allow list: if false;
      allow update: if isOwner(homeId) && request.resource.data.createdBy == resource.data.createdBy;
      allow delete: if isOwner(homeId);

      match /members/{uid} {
        function inviteFor(code) {
          return get(/databases/$(database)/documents/invites/$(code)).data;
        }

        // Quoting an invite: it must exist, be for this home, be unexpired, and
        // the new record must take exactly the role (and end date) the invite grants.
        function joinsWithInvite(data) {
          let invite = inviteFor(data.inviteCode);
          return data.inviteCode is string
                 && invite.homeId == homeId
                 && invite.expiresAt > request.time
                 && data.role == invite.role
                 && (
                   (invite.role == 'member' && !('expiresAt' in data))
                   || (invite.role == 'sitter' && data.expiresAt == invite.accessUntil)
                 );
        }

        // The creator's own record, written in the same batch as a brand-new home.
        function foundsHome(data) {
          return data.role == 'owner'
                 && !exists(homePath(homeId))
                 && getAfter(homePath(homeId)).data.createdBy == request.auth.uid;
        }

        allow read: if isMember(homeId);
        allow create: if signedIn()
                      && uid == request.auth.uid
                      && (foundsHome(request.resource.data) || joinsWithInvite(request.resource.data));
        // People may rename themselves, pick a colour and register their phone for
        // push. Role, end date and the invite used can never be edited.
        allow update: if isMember(homeId)
                      && uid == request.auth.uid
                      && onlyChanges(['name', 'tint', 'fcmTokens']);
        // Leave the home yourself, or be removed by the owner.
        allow delete: if signedIn() && (uid == request.auth.uid || isOwner(homeId));
      }

      match /pets/{petId} {
        allow read: if isMember(homeId);
        allow write: if canEdit(homeId);
      }

      match /needs/{needId} {
        allow read: if isMember(homeId);
        allow create, delete: if canEdit(homeId);
        // Ticking a task also records the last two times it was done; a sitter may
        // write only those two fields.
        allow update: if canEdit(homeId)
                      || (isMember(homeId) && onlyChanges(['lastDone', 'prevDone']));
      }

      match /days/{dayKey} {
        allow read: if isMember(homeId);
        // Everyone in the home, sitters included, can tick and undo.
        allow create: if isMember(homeId) && request.resource.data.keys().hasOnly(['logs']);
        allow update: if isMember(homeId) && onlyChanges(['logs']);
        allow delete: if isOwner(homeId);
      }

      match /supplies/{supplyId} {
        allow read: if isMember(homeId);
        allow write: if canEdit(homeId);
        // Ticking a task uses up its supply, so a sitter may change how much is left, and nothing else.
        allow update: if isMember(homeId) && onlyChanges(['remaining']);
      }
    }

    match /invites/{code} {
      // Anyone signed in who knows a code can look it up; codes cannot be listed.
      allow get: if signedIn();
      allow list: if false;
      // Members (not sitters) invite people. An invite never grants "owner"
      // and lasts at most a week.
      allow create: if signedIn()
                    && canEdit(request.resource.data.homeId)
                    && request.resource.data.createdBy == request.auth.uid
                    && request.resource.data.role in ['member', 'sitter']
                    && request.resource.data.expiresAt is timestamp
                    && request.resource.data.expiresAt > request.time
                    && request.resource.data.expiresAt < request.time + duration.value(8, 'd')
                    && (request.resource.data.role == 'member' || request.resource.data.accessUntil is timestamp);
      allow update: if false;
      allow delete: if signedIn() && canEdit(resource.data.homeId);
    }
  }
}

6. Usage and billing: stay on the free Spark plan. Do not add a payment card.

When done, tell me: the project ID, that anonymous sign-in is on, the database location, that the
rules are published, and where google-services.json was saved.
```

After this, copy `google-services.json` into the `app` folder (prompt 7 does it for you).

---

## 3. Set up AdMob (ads and the consent form) – LATER, not for the first release

The first release has no ads (the ads code is not even in the app). Use this prompt only once the
app has users and you decide to add ads; then also rebuild with ads on (see app/build.gradle.kts)
and update the privacy policy and the Play "Ads" and Data safety answers.

```
Help me set up Google AdMob for my Android app "Pet Window" (package com.harirrou.petwindow).
Work at https://admob.google.com. Pause so I can sign in, accept terms, and enter any payment,
tax or address details myself. Do not change anything that already exists in my account.

1. Apps > Add app > Android > "Is the app listed on a supported app store?": choose No.
   App name "Pet Window". Turn user metrics off.
2. In that app, add an ad unit: format "Banner", name "pet-window-banner". Keep the defaults.
3. Privacy & messaging:
   a. Create a "European regulations" (GDPR) message for the Pet Window app. Language English.
      Use the default design, with "Do not consent" shown as a button. Privacy policy URL: leave it
      for me to fill in later if it is required, and tell me. Publish it.
   b. Create a "US state regulations" message for the same app, defaults, and publish it.
4. Tell me two IDs, exactly as AdMob shows them:
   - the App ID (looks like ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY)
   - the banner Ad unit ID (looks like ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ)

Note: new apps can take a while to show real ads; that is expected.
```

---

## 4. Publish the privacy policy page

```
I need a public web page for my app's privacy policy, hosted free on GitHub Pages. Pause so I can
sign in to GitHub myself.

1. On github.com create a new PUBLIC repository named "pet-window-privacy" with a README.
2. Add a file named index.md containing exactly the text below (replace [DATE OF PUBLICATION]
   with today's date, written like "December 1, 2026"). Commit it to the main branch.
3. Settings > Pages: Source "Deploy from a branch", branch "main", folder "/ (root)". Save.
4. Wait until the page is live (it can take a minute or two), open it, and check that the whole
   policy shows.

Give me the final URL (it will look like https://<my-username>.github.io/pet-window-privacy/).

--- policy text starts ---
# Pet Window – Privacy Policy

Last updated: [DATE OF PUBLICATION]

Pet Window helps a household keep track of pet care and checks whether the weather is right for a walk. This policy explains what the app stores, where,
and why. Contact: [YOUR_CONTACT_EMAIL]

## What we store

**Your home's care records.** The names you give your home, yourself, your pets and their tasks;
when each task was done and by which member of the home; supplies and amounts you enter.

- If you use the app on one phone only, this stays on that phone.
- If you share a home, it is stored in Google Cloud Firestore (Firebase) so every member's phone
  can show it. Only members of that home can read it.

**An anonymous ID.** To share a home, each phone gets a random ID from Firebase Authentication.
We do not ask for your email, phone number or real name. The name you type can be a nickname.

**Pet photos** you add stay on the phone where you added them. They are not uploaded.

## Location (optional)

The walk check needs to know roughly where you walk. If you choose **Use my location**, the app
reads the phone's approximate location once. If you type a town instead, no location is read.
To get the weather, the app sends coordinates rounded to about 1 km to our weather service, which
passes them on to MET Norway (the Norwegian Meteorological Institute). The place is kept on your
phone only.

## Ads

Pet Window shows no ads and contains no advertising code. If that ever changes, this policy will be
updated first, and you will be asked for your consent where the law requires it.

## What we do not do

We do not sell your data. We do not show ads. We do not use analytics or advertising IDs. We do not read your contacts, photos (other than
one you pick for a pet), or messages.

## Notifications

Reminders are worked out on your phone. They are only shown when a task is due and nobody in the
home has done it.

## Keeping and deleting data

- Care history on the phone is kept for 90 days.
- In a shared home, the owner can delete the home for everyone: **Home → Delete this home**.
  Other members can leave it: **Home → Leave this home**.
- Uninstalling the app removes everything stored on the phone.
- To ask for deletion of anything else, write to [YOUR_CONTACT_EMAIL].

## Children

Pet Window is not directed at children under 13.

## Changes

If this policy changes, the new version will be published at this address with a new date.
--- policy text ends ---
```

Before pasting, replace `[YOUR_CONTACT_EMAIL]` in the policy text with your contact address.

---

## 5. Prepare the Google Play listing

```
Help me prepare my app's listing in Google Play Console (https://play.google.com/console). Pause
so I can sign in. Do NOT upload any app bundle, do NOT start any release or review, and do NOT
click "Send for review" or "Publish". Ask me before saving anything you are unsure of.

1. Create app: name "Pet Window: Care & Walk Check", default language English (United States),
   App (not game), Free. Accept the declarations only after showing them to me.
2. Store settings: category "Lifestyle". Contact email [YOUR_CONTACT_EMAIL].
3. Main store listing:
   - App name: Pet Window: Care & Walk Check
   - Short description: Who fed the dog? Is it OK to walk now? One board the whole home shares.
   - Full description: the text between the markers below.
   Leave graphics empty; I will add real screenshots myself.
4. App content:
   - Privacy policy: [PRIVACY POLICY URL FROM PROMPT 4]
   - Ads: No, the app does not contain ads.
   - App access: All functionality is available without special access (no login).
   - Target audience: 13 and over (13-15, 16-17, 18+). Not designed for children.
   - Content rating questionnaire: category "Utility, productivity, communication, or other".
     Answer No to violence, sexuality, language, controlled substances, gambling. Users can
     interact/share: Yes (members of the same home share names and care logs). Shares location
     with other users: No.
   - Data safety, with these answers:
     * Collects or shares data: Yes. Encrypted in transit: Yes. Users can request deletion: Yes.
     * Location > Approximate location: collected, optional, purpose App functionality; shared
       with a weather service (rounded coordinates).
     * Personal info > Name: collected, purpose App functionality, not shared outside the home.
     * Personal info > User IDs: collected, App functionality.
     * App activity > Other user-generated content / in-app actions: collected, App functionality.
     * Device or other IDs: not collected. Advertising ID: the app does not use it.
   - Government app: No. Financial features: None. Health: No.
5. Show me a summary of every section and which still need something from me.

--- full description starts ---
Did someone already feed the dog? Was the cat's tablet given? Is the pavement too hot for paws right
now? Pet Window answers in one glance.

ONE BOARD FOR THE WHOLE HOME
Every pet, every task, and who did it. Tap once when it's done, and everyone at home sees it on
their phone straight away.

IS IT OK TO WALK NOW?
The walk check reads the forecast and estimates how hot the pavement is in the sun. It tells you
"Good to walk", "Take care" or "Better wait", why, and when the next good time is. Feels-like
temperature, UV, rain and wind for the next 24 hours.

A WARNING BEFORE ANYTHING IS DONE TWICE
Tap a meal that was already given and Pet Window asks first. For medicine it asks you to confirm, so
nobody gives a second dose by mistake.

REMINDERS ONLY WHEN THEY MATTER
A reminder comes only when something is due and nobody has done it. If someone else already did
it, your phone stays quiet.

EVERY ANIMAL
Dogs, cats, rabbits, guinea pigs, hamsters, birds, fish, reptiles, horses, chickens. Daily tasks,
every few days, monthly or yearly.

NEVER RUN OUT
Link food or medicine to a task and Pet Window counts down the days left.

FREE, WITH NO LIMITS AND NO ADS
Unlimited pets and unlimited people. No account, no email, no ads. Your history is always yours to
export.

Also: home-screen widget, upcoming view for the next 30 days, spreadsheet export.

Pavement heat is an estimate from the forecast and the height of the sun. Always check the ground
with the back of your hand before a walk.
--- full description ends ---
```

---

## 6. Point the weather at your Cloudflare proxy (optional, recommended)

The app now calls MET Norway directly. Your Kite Window proxy already talks to MET Norway; using it
keeps the contact header and caching in one place.

```
Open my Cloudflare dashboard (https://dash.cloudflare.com), Workers & Pages, and find the Worker I
use as a weather proxy for my apps (it forwards requests to api.met.no). Pause so I can sign in.
Do not deploy anything until I say "deploy".

1. Open the Worker's code and explain to me, in plain words, which paths it forwards and how.
2. Propose the smallest change so that this request works:
     GET <worker-url>/locationforecast/2.0/complete?lat=40.71&lon=-74.01
   forwarding to
     https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=..&lon=..
   with a User-Agent header naming my apps and my contact address, and caching each answer for
   30 minutes. Existing paths used by my other apps must keep working exactly as they do now.
3. Show me the full new code and a list of what changed. Wait for me to say "deploy".
4. After I say deploy: deploy, then open the example URL above in a new tab and confirm it
   returns JSON with "timeseries" in it.

Tell me the final URL to use, ending in /locationforecast/2.0/complete
```

---

## 7. For Claude Code on your PC (not the browser)

Open Claude Code in `C:\Users\ASUS\MyAppsMobile\Fed Yet\fedyet` and paste:

```
This is my Android app "Pet Window" (Kotlin, Jetpack Compose). Read README.md first. I'm on
Windows and don't know Git or Kotlin, so explain each step in plain words and ask me before
anything you are unsure of. Never print or store passwords in files that go into Git.

1. Copy google-services.json from my Downloads folder (ask me the exact path if you can't find
   it) into the app folder, next to app/build.gradle.kts. Confirm .gitignore lists it.
2. Put in my IDs:
   - app/src/main/java/com/harirrou/fedyet/AppConfig.kt:
       CONTACT_EMAIL = "<my contact email>"
       WEATHER_URL = "<my Cloudflare URL ending in /locationforecast/2.0/complete>" (only if I
       give you one; otherwise leave it)
   Ask me for each value.
3. Run the tests: gradlew.bat :engine:test :app:testDebugUnitTest. All must pass.
4. Build a debug APK (gradlew.bat :app:assembleDebug) so I can test sync on two phones. Tell me
   where the APK is.
5. Create my upload signing key with keytool (ask me for the passwords; type nothing secret into
   files). Save the .jks file OUTSIDE the project folder, e.g. C:\Users\ASUS\keys\petwindow.jks,
   and remind me to back it up in two places.
6. Add a release signing config that reads the key path and passwords from
   %USERPROFILE%\.gradle\gradle.properties (not from the project), then build the release bundle:
   gradlew.bat :app:bundleRelease. Tell me where the .aab file is.
7. Confirm the release build has no ads: app/build.gradle.kts must not set petwindow.ads=true.
   Remind me to upload the .aab in Play Console myself.
```
