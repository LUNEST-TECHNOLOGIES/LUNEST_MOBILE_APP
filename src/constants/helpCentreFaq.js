// Help Centre FAQ, grouped as in the Figma design (help center, node 108:48975).
// Text in **double asterisks** is shown bold.

export const HELP_CENTRE_FAQ = [
  {
    category: "For Guests",
    items: [
      {
        q: "How do I book a property on **LUNEST**?",
        a: "Go to the **Homescreen**, enter your** location**, **dates**, and **number of guests**. Browse **listings**, tap on one you like, and follow the steps to complete your booking. You’ll get a confirmation once your payment is successful.",
      },
      {
        q: "Can I cancel a booking?",
        a: "**Yes!** Go to **Bookings**, select your booking, and tap **Cancel**.\n**Note:** Each host has their own cancellation policy, which you’ll see before booking.",
      },
      {
        q: "How do I know the property is real?",
        a: "All listings on **LUNEST** go through a strict verification process, including **host KYC**, **property checks**, and **photo validation**. If something seems off, you can **report it** from the listing or booking page.",
      },
      {
        q: "What happens if I have a problem during my stay?",
        a: "Tap **Support** in the app and choose **Report a Problem** or **Chat with Support**. We’re available **24/7** to assist you.",
      },
      {
        q: "Is my payment secure?",
        a: "**Absolutely.** All payments on **LUNEST** are encrypted and processed through **verified** channels. Your card details are never stored on our servers.",
      },
    ],
  },
  {
    category: "For Landlords",
    items: [
      {
        q: "How do I list my property on **LUNEST**?",
        a: "**Tap Create Listing** in the app or web dashboard. You’ll be guided through adding photos, setting prices, writing descriptions, and completing **KYC** verification.",
      },
      {
        q: "When do I get paid?",
        a: "Payouts are processed **24–48 hours** after guest check-in, minus **LUNEST’s** service fee. You can track your earnings in the Wallet section of your dashboard.",
      },
      {
        q: "What documents do I need for verification?",
        a: "To list a property, you’ll need a **valid government-issued ID** and **proof of property ownership** or **authorization to host** (e.g., utility bill, tenancy agreement).",
      },
      {
        q: "Can I block dates or pause my listing?",
        a: "Yes! Go to your **Listings > Select Property > Calendar**, then mark the dates you want to block or pause visibility completely from the settings tab.",
      },
      {
        q: "What if a guest damages my property?",
        a: "We encourage both parties to **report any issues** immediately. You can file a report via **Report a Problem**, and our team will assist with resolving it based on our host protection policy.",
      },
    ],
  },
  {
    category: "Account & Security",
    items: [
      {
        q: "I forgot my password. What should I do?",
        a: "On the **login screen**, tap** Forgot Password** and follow the instructions sent to your email or phone number",
      },
      {
        q: "How do I verify my identity?",
        a: "Go to **Profile > Verification,** and **upload the required documents**. Verification usually takes **1–2 business days.**",
      },
      {
        q: "How do I change my email or phone number?",
        a: "Go to **Settings > Account Info**, then **update your contact details**. You may be asked to re-verify your identity.",
      },
    ],
  },
  {
    category: "App & Technical",
    items: [
      {
        q: "The app isn’t working or keeps crashing. What do I do?",
        a: "Try **updating the app** to the latest version. If the problem persists, **clear your cache** or **reinstall the app**. You can also report it directly via **Report a Problem**.",
      },
      {
        q: "I’m not receiving notifications?",
        a: "Make sure app notifications are enabled in your **phone settings**. Also, check that Notification Settings in the app are turned on.",
      },
    ],
  },
  {
    category: "Payments & Refunds",
    items: [
      {
        q: "Can I pay in cash?",
        a: "**No. LUNEST** only accepts secure online payments to protect both **guests** and **hosts.**",
      },
      {
        q: "How long do refunds take?",
        a: "Refunds are processed within **3–7 business days**, depending on your bank or payment method. You’ll get a notification once it’s processed.",
      },
    ],
  },
  {
    category: "General",
    items: [
      {
        q: "How can I contact **LUNEST** support?",
        a: "Go to the **Support tab** in the app to **chat with us**, **report a problem**, or **visit the Help Centre**. We’re available **24/7**.",
      },
      {
        q: "Is **LUNEST** available in all Nigerian cities?",
        a: "We’re expanding rapidly! While **LUNEST** covers major cities like **Lagos, Abuja, Asaba **and** Port Harcourt**, new locations are added regularly. Search your location in the app to see what’s available.",
      },
    ],
  },
];

/** Plain text of a **bold**-marked string, for search. */
export const plainText = (s = "") => s.replace(/\*\*/g, "");
