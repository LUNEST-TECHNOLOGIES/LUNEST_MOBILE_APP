// Help Centre questions. Each one opens its article on the LUNEST website
// (https://www.lunest.app/help/<slug>) in an in-app browser.
// Keep in sync with Lunest_Waitlist/src/data/helpArticles.js.

export const HELP_BASE_URL = "https://www.lunest.app/help";

export const HELP_ARTICLES = [
  { slug: "what-is-lunest", question: "What is LUNEST?" },
  { slug: "find-the-right-space", question: "Can I find the right space for my needs?" },
  { slug: "how-properties-are-verified", question: "How are properties verified on LUNEST?" },
  { slug: "see-property-before-paying", question: "Can I see the property before I pay?" },
  { slug: "do-i-need-a-rental-agent", question: "Do I still need a rental agent?" },
  { slug: "full-cost-before-booking", question: "Will I know the full cost before booking?" },
  { slug: "tenancy-agreements-and-documents", question: "How do tenancy agreements and documents work on LUNEST?" },
  { slug: "is-my-money-safe", question: "Is my money safe when I book?" },
  { slug: "cancellation-and-refunds", question: "What is the cancellation and refund policy?" },
  { slug: "become-a-host", question: "Can I become a LUNEST host or landlord?" },
  { slug: "how-to-book", question: "How do I book or rent a space on LUNEST?" },
];

export const helpArticleUrl = (slug) => `${HELP_BASE_URL}/${slug}`;
