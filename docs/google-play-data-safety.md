# Google Play: Data safety answers for LUNEST (Android 1.0.0)

Fill in Play Console → App content → Data safety with these answers. They describe the app as built
on 13 Dec 2026, after the Didit SDK was removed (no face scans or ID-document photos are collected).
Update this file if what the app collects changes.

## Overview questions

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | **Yes** |
| Is all of the user data collected by your app encrypted in transit? | **Yes** (all API traffic is HTTPS to api.lunest.app) |
| Do you provide a way for users to request that their data is deleted? | **Yes**: in-app at Profile → Login & security → Delete My Account, and on the web at https://www.lunest.app/delete-account |
| Privacy policy URL | https://www.lunest.app/privacy-policy |

"Shared" means sent to a third party for its own use. Payment processors (Paystack, Kora), hosting
(AWS) and email/SMS providers act as service providers on LUNEST's behalf, so Google does not count
them as sharing. Every row below is therefore **Collected: Yes, Shared: No**.

## Data types

| Category → data type | Required or optional | Purposes to tick |
|---|---|---|
| **Location** → Approximate location | Optional | App functionality (nearby stays), Personalization |
| **Location** → Precise location | Optional | App functionality (pinning a property address, nearby stays) |
| **Personal info** → Name | Required | App functionality, Account management, Fraud prevention, security and compliance |
| **Personal info** → Email address | Required | App functionality, Account management, Developer communications |
| **Personal info** → Phone number | Required | Account management, Fraud prevention, security and compliance |
| **Personal info** → Address | Optional (hosts: required for listings) | App functionality |
| **Personal info** → Other info (date of birth, gender) | Optional | Account management, Fraud prevention, security and compliance |
| **Personal info** → User IDs (NIN for identity verification) | Optional (required to host or book) | Fraud prevention, security and compliance |
| **Financial info** → Purchase history (bookings, payments, wallet) | Required | App functionality, Account management |
| **Financial info** → Other financial info (bank account for host payouts) | Optional | App functionality |
| **Messages** → Other in-app messages (host and guest chat) | Optional | App functionality |
| **Photos and videos** → Photos (profile picture, listing photos) | Optional | App functionality |
| **Photos and videos** → Videos (listing videos) | Optional | App functionality |
| **App activity** → App interactions | Required | Analytics, App functionality, Fraud prevention, security and compliance |
| **App activity** → Other user-generated content (listings, reviews, agreement signatures) | Optional | App functionality |
| **App info and performance** → Crash logs / Diagnostics | Required | Analytics, App functionality |

### Not collected (leave unticked)

- **Financial info → User payment info:** card details are typed into the Paystack/Kora checkout, never into LUNEST.
- **Health and fitness**, **Contacts**, **Calendar**, **Audio**, **Files and docs**, **Web browsing**, **Installed apps**.
- **Device or other IDs:** none that are tied to the user.
- **Photos → face or ID images:** not collected since Didit was removed. Kora checks the NIN number only.

## Before you submit

- The in-app deletion option and the web deletion page are both live (checked 13 Dec 2026).
- If Didit or any other face or ID-photo verification comes back, add Personal info → "Other info" for
  biometric or ID images, and declare it in the privacy policy, before releasing that build.
