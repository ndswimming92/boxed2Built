/**
 * Built-in H1 of each public page, keyed by path. A page shows this unless an
 * option is live for it under Admin > Page Headings. City and service landing
 * pages keep theirs in serviceLocations.ts and serviceLandingPages.ts.
 */
export const PAGE_H1S = {
  '/': 'Furniture Assembly in Spring Hill, TN',
  '/services': 'Furniture Assembly Services in Spring Hill, TN',
  '/services/furniture-assembly': 'Furniture Assembly in Spring Hill, TN',
  '/services/tv-mounting': 'Professional TV Mounting Service in Spring Hill, TN',
  '/service-areas': 'Furniture Assembly Service Areas in Middle Tennessee',
  '/about': 'About Boxed2Built – Furniture Assembly in Spring Hill, TN',
  '/contact': 'Furniture Assembly & Handyman Services in Spring Hill, TN',
  '/partners': 'Partner with Boxed2Built',
  '/gallery': 'Our Professional Furniture Assembly Work',
  '/faq': 'Furniture Assembly FAQs in Spring Hill, TN',
  '/news': 'Furniture Deals & Sales Near Spring Hill, TN',
  '/gift-cards': 'Give the Gift of a Finished Room',
  '/store': 'The Boxed2Built Print Shop',
} as const;

export type StaticH1Path = keyof typeof PAGE_H1S;
