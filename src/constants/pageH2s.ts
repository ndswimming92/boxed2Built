/**
 * Built-in section headings (H2s) that can be changed under Admin > Page
 * Headings, keyed by page and then by a short section name. The section name is
 * stored in the database as `h2:<name>`, so do not rename one.
 *
 * Only sections where wording can help search are here; sign-off lines such as
 * "Ready to Get Started?" are not.
 */
export const PAGE_H2S = {
  '/': {
    why: 'Why Choose Boxed2Built?',
    visit: 'From Cardboard Chaos to Room Reveal — in One Visit',
    compare: 'Why Choose Boxed2Built Instead of a Marketplace App?',
  },
  '/services': {
    services: 'Spring Hill Furniture Assembly & Handyman Services',
    why: 'Why Choose Boxed2Built for Furniture Assembly?',
  },
  '/services/furniture-assembly': {
    why: 'Why Choose Boxed2Built for Furniture Assembly?',
    pricing: 'Furniture Assembly Services & Pricing',
    process: 'Our Furniture Assembly Process',
    brands: 'Furniture Brands We Assemble',
    items: 'What We Assemble',
  },
  '/services/tv-mounting': {
    pricing: 'TV Mounting Services & Pricing',
    process: 'Our TV Mounting Process',
  },
  '/service-areas': {
    cities: 'Cities We Serve',
  },
  '/about': {
    expect: 'What You Can Expect',
    community: 'Serving Our Community',
  },
  '/partners': {
    realtors: 'For Realtors',
    hosts: 'For Airbnb Hosts, Landlords & Property Managers',
  },
  '/gift-cards': {
    how: 'How It Works',
  },
} as const;

/** Same for the service landing pages, which share one layout. */
export const landingPageH2s = (content: { pricingHeading: string; showcase: { heading: string } }) => ({
  benefits: 'What You Get',
  pricing: content.pricingHeading,
  showcase: content.showcase.heading,
});

/** Same for the city pages. */
export const cityPageH2s = (city: string) => ({
  services: `Services We Provide in ${city}`,
  popular: `Most Requested in ${city}`,
});
