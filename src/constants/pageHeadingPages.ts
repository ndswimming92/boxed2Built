import { PAGE_H1S } from './pageH1s';
import type { StaticH1Path } from './pageH1s';
import { PAGE_H2S, cityPageH2s, landingPageH2s } from './pageH2s';
import { SERVICE_LANDING_PAGES } from './serviceLandingPages';
import { SERVICE_LOCATIONS } from './serviceLocations';

export interface HeadingPage {
  path: string;
  name: string;
  /** Built-in H1. */
  builtIn: string;
  /** Built-in H2s that can be changed, by section name. */
  sections: Readonly<Record<string, string>>;
  /** Pages where a smaller line sits under the heading and stays as it is. */
  hasSubline?: boolean;
}

const fixed = (path: StaticH1Path, name: string, hasSubline = false): HeadingPage => ({
  path,
  name,
  builtIn: PAGE_H1S[path],
  sections: (PAGE_H2S as Partial<Record<string, Readonly<Record<string, string>>>>)[path] ?? {},
  hasSubline,
});

/** Every public page whose headings can be changed under Admin > Page Headings. Admin only: pulls in all page content. */
export const HEADING_PAGE_GROUPS: { name: string; pages: HeadingPage[] }[] = [
  {
    name: 'Main pages',
    pages: [
      fixed('/', 'Home', true),
      fixed('/services', 'Services'),
      fixed('/service-areas', 'Service areas'),
      fixed('/contact', 'Contact'),
      fixed('/about', 'About'),
      fixed('/faq', 'FAQ'),
      fixed('/gallery', 'Gallery'),
      fixed('/partners', 'Partners'),
      fixed('/news', 'Deals & news'),
      fixed('/gift-cards', 'Gift cards', true),
      fixed('/store', 'Print shop'),
    ],
  },
  {
    name: 'Service pages',
    pages: [
      fixed('/services/furniture-assembly', 'Furniture assembly'),
      fixed('/services/tv-mounting', 'TV mounting'),
      ...SERVICE_LANDING_PAGES.map((page) => ({
        path: `/services/${page.slug}`,
        name: page.h1.replace(/ in Spring Hill, TN$/, ''),
        builtIn: page.h1,
        sections: landingPageH2s(page),
      })),
    ],
  },
  {
    name: 'City pages',
    pages: SERVICE_LOCATIONS.map((page) => ({
      path: `/service-areas/${page.slug}`,
      name: page.city,
      builtIn: page.h1,
      sections: cityPageH2s(page.city),
    })),
  },
];
