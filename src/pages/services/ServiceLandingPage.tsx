import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Head } from 'vite-react-ssg';
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import EnhancedLocalBusinessSchema from '../../components/seo/EnhancedLocalBusinessSchema';
import FAQSchema from '../../components/seo/FAQSchema';
import BreadcrumbSchema from '../../components/seo/BreadcrumbSchema';
import ServiceSchema from '../../components/seo/ServiceSchema';
import Breadcrumbs from '../../components/ui/Breadcrumbs';
import Header from '../../components/layout/Header';
import Footer from '../../components/layout/Footer';
import CallButton from '../../components/ui/CallButton';
import Testimonials from '../../components/sections/Testimonials';
import { trackEvent } from '../../utils/analytics';
import { formatPhoneForDisplay } from '../../services/communicationService';
import { useBusinessLoaderData } from '../../hooks/useBusinessLoaderData';
import type { ServiceLandingContent } from '../../constants/serviceLandingPages';
import { serviceLandingPath } from '../../constants/serviceLandingPages';
import {
  SERVICE_LOCATIONS,
  SITE_URL,
  locationLabel,
  locationPath,
} from '../../constants/serviceLocations';
import { usePageH1, usePageH2s } from '../../hooks/usePageHeadings';
import { landingPageH2s } from '../../constants/pageH2s';

// One distinct icon per card, picked by position, so a row of cards doesn't
// repeat the same mark.
const HIGHLIGHT_ICONS = [ShieldCheck, Wrench, Clock, MapPin, PackageCheck, CalendarCheck];

interface ServiceLandingPageProps {
  content: ServiceLandingContent;
}

const ServiceLandingPage: React.FC<ServiceLandingPageProps> = ({ content }) => {
  const h1 = usePageH1(`/services/${content.slug}`, content.h1);
  const h2 = usePageH2s(`/services/${content.slug}`, landingPageH2s(content));
  const businessData = useBusinessLoaderData();
  const [introOpen, setIntroOpen] = useState(false);
  const phoneDisplay = formatPhoneForDisplay(
    (businessData?.info?.phone || '+16154034538').replace(/^\+1/, ''),
  );

  const path = serviceLandingPath(content.slug);
  const canonical = `${SITE_URL}${path}`;

  // Only the tiers with a real dollar figure belong in Offer schema — quoted
  // work has no price to state, and inventing one would misrepresent it.
  const schemaOffers = content.pricing
    .filter((tier): tier is typeof tier & { price: string } => Boolean(tier.price))
    .map((tier) => ({
      name: tier.name,
      description: tier.description,
      price: tier.price,
    }));

  const handleContactClick = (source: string) => {
    trackEvent('contact_click', source, {
      event_category: 'contact',
      event_label: `${source}_${content.slug}`,
      page_section: `${content.slug}_page`,
    });
  };

  return (
    <>
      <Head>
        <title>{content.metaTitle}</title>
        <meta name="description" content={content.metaDescription} />
        <link rel="canonical" href={canonical} />
        <meta property="og:url" content={canonical} />
        <meta property="og:title" content={content.ogTitle} />
        <meta property="og:description" content={content.ogDescription} />
        <meta name="twitter:title" content={content.ogTitle} />
        <meta name="twitter:description" content={content.ogDescription} />
      </Head>

      <EnhancedLocalBusinessSchema businessData={businessData} />
      <FAQSchema faqs={content.faqs} />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${SITE_URL}/` },
          { name: 'Services', url: `${SITE_URL}/services` },
          { name: content.breadcrumbLabel, url: canonical },
        ]}
      />
      <ServiceSchema
        name={content.schemaName}
        description={content.schemaDescription}
        url={canonical}
        serviceType={content.serviceType}
        offers={schemaOffers}
        areaServed={SERVICE_LOCATIONS.map((location) => locationLabel(location))}
      />

      <Header />

      <main className="min-h-screen">
        <div className="bg-linear-to-br from-blue-50 via-white to-blue-50 pt-22 xl:pt-32 pb-16">
          <div className="container mx-auto px-4">
            <Breadcrumbs
              items={[
                { label: 'Home', href: '/' },
                { label: 'Services', href: '/services' },
                { label: content.breadcrumbLabel, href: path, current: true },
              ]}
            />

            <div className="max-w-4xl mx-auto text-center mt-8">
              <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-gray-900 mb-6">{h1}</h1>
              <p className="text-xl md:text-2xl text-gray-700 mb-8 leading-relaxed">
                {content.heroSubtitle}
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link
                  to="/contact"
                  onClick={() => handleContactClick('hero_quote')}
                  className="inline-flex items-center justify-center px-8 py-4 bg-brand-gold-cta text-brand-navy-deep font-semibold rounded-lg hover:bg-brand-gold-cta-hover transition-colors shadow-md border-2 border-brand-gold-cta hover:border-brand-gold-cta-hover"
                >
                  Get a Free Quote
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Link>
                <CallButton size="lg" pageSection={`${content.slug}_hero`} />
              </div>
            </div>
          </div>
        </div>

        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-3xl mx-auto">
              {/* On phones only the first paragraph shows until "Read more" is
                  tapped; every paragraph stays in the page and shows from md up. */}
              {content.intro.map((paragraph, index) => (
                <p
                  key={index}
                  className={`text-base md:text-lg text-gray-700 leading-relaxed mb-6 ${
                    index > 0 && !introOpen ? 'hidden md:block' : ''
                  }`}
                >
                  {paragraph}
                </p>
              ))}
              {content.intro.length > 1 && !introOpen && (
                <button
                  type="button"
                  onClick={() => setIntroOpen(true)}
                  className="md:hidden -mt-3 min-h-[44px] text-brand-navy-deep font-semibold"
                >
                  Read more
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="py-16 bg-gray-50">
          <div className="container mx-auto px-4">
            <div className="max-w-6xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-12 text-center">{h2.benefits}</h2>
              <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
                {content.highlights.map((highlight, index) => {
                  const HighlightIcon = HIGHLIGHT_ICONS[index % HIGHLIGHT_ICONS.length];
                  return (
                    <div key={index} className="text-center">
                      <div className="inline-flex items-center justify-center w-16 h-16 bg-brand-navy-deep rounded-full mb-4">
                        <HighlightIcon className="w-8 h-8 text-brand-gold-cta" />
                      </div>
                      <h3 className="text-xl font-semibold text-gray-900 mb-2">{highlight.title}</h3>
                      <p className="text-gray-600 leading-relaxed">{highlight.description}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6 text-center">{h2.pricing}</h2>
              <p className="text-lg text-gray-700 mb-12 text-center">{content.pricingIntro}</p>
              <div className="grid gap-6">
                {content.pricing.map((tier, index) => (
                  <div
                    key={index}
                    className="bg-gray-50 rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex-1">
                        <h3 className="text-xl font-semibold text-gray-900 mb-2">{tier.name}</h3>
                        <p className="text-gray-600">{tier.description}</p>
                      </div>
                      <div className="mt-4 sm:mt-0 sm:ml-6 sm:text-right sm:min-w-[9rem]">
                        {tier.price ? (
                          <>
                            <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Starting at</div>
                            <div className="text-3xl font-bold text-brand-navy-deep">${tier.price}</div>
                          </>
                        ) : (
                          <div className="text-base font-semibold text-brand-navy-deep">
                            {tier.priceNote}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-8 bg-white border border-gray-200 border-l-4 border-l-brand-gold-cta rounded-lg p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-3">
                  Included with every job:
                </h3>
                <ul className="space-y-2 text-gray-700">
                  {content.alsoIncluded.map((item, index) => (
                    <li key={index} className="flex items-start">
                      <CheckCircle2 className="w-5 h-5 text-brand-gold-dark mr-2 shrink-0 mt-0.5" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 text-center">
                <p className="text-gray-600 mb-4">
                  Not sure which tier fits? Call or text {phoneDisplay} and we will quote your
                  exact list.
                </p>
                <Link
                  to="/contact"
                  onClick={() => handleContactClick('pricing_quote')}
                  className="inline-flex items-center text-brand-navy-deep font-semibold hover:text-brand-gold-dark transition-colors"
                >
                  Get a Custom Quote
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-gray-50">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-12 text-center">
                {content.processHeading}
              </h2>
              <div className="space-y-8">
                {content.process.map((step, index) => (
                  <div key={index} className="flex gap-6">
                    <div className="shrink-0">
                      <div className="w-12 h-12 bg-brand-navy-deep text-brand-gold rounded-full flex items-center justify-center text-xl font-bold">
                        {index + 1}
                      </div>
                    </div>
                    <div className="flex-1">
                      <h3 className="text-xl font-semibold text-gray-900 mb-2">{step.title}</h3>
                      <p className="text-gray-600 leading-relaxed">{step.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-brand-navy-deep text-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold mb-6 text-center">{h2.showcase}</h2>
              <p className="text-lg text-center text-blue-100 mb-12">{content.showcase.intro}</p>
              <ul className="flex flex-wrap justify-center gap-x-6 gap-y-3">
                {content.showcase.items.map((item, index) => (
                  <li key={index} className="flex items-center text-lg font-medium text-blue-50">
                    <span className="mr-2 text-brand-gold-cta" aria-hidden="true">•</span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4 text-center">
                Where We Provide This Service
              </h2>
              <p className="text-lg text-gray-700 mb-10 text-center">
                Same pricing in all nine cities, with no travel fee inside our standard area.
              </p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {SERVICE_LOCATIONS.map((location) => (
                  <Link
                    key={location.slug}
                    to={locationPath(location.slug)}
                    className="bg-gray-50 hover:bg-blue-50 border border-gray-200 hover:border-blue-200 rounded-lg px-4 py-3 text-gray-700 hover:text-blue-800 text-sm font-medium text-center transition-colors"
                  >
                    {locationLabel(location)}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-gray-50">
          <div className="container mx-auto px-4">
            <Testimonials />
          </div>
        </section>

        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-12 text-center">
                Frequently Asked Questions
              </h2>
              <div className="space-y-6">
                {content.faqs.map((faq, index) => (
                  <details key={index} className="bg-gray-50 rounded-lg shadow-md p-6 group">
                    <summary className="flex items-center justify-between cursor-pointer list-none">
                      <h3 className="text-lg font-semibold text-gray-900 pr-4">{faq.question}</h3>
                      <ArrowRight className="w-5 h-5 text-gray-400 group-open:rotate-90 transition-transform shrink-0" />
                    </summary>
                    <div className="mt-4 text-gray-600 leading-relaxed">{faq.answer}</div>
                  </details>
                ))}
              </div>
              <div className="text-center mt-8">
                <Link
                  to="/faq"
                  className="inline-flex items-center text-brand-navy-deep font-semibold hover:text-brand-gold-dark transition-colors"
                >
                  View All FAQs
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="py-10 bg-white border-t border-gray-100">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <p className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4 text-center">
                Explore More
              </p>
              <div className="grid sm:grid-cols-2 gap-3 max-w-2xl mx-auto">
                {content.related.map((link) => (
                  <Link
                    key={link.href}
                    to={link.href}
                    className="group flex items-center justify-between bg-white hover:bg-gray-50 border border-gray-200 hover:border-brand-gold-cta shadow-sm rounded-lg px-5 py-4 transition-colors"
                  >
                    <div>
                      <p className="text-brand-navy-deep font-semibold text-sm">{link.title}</p>
                      <p className="text-gray-600 text-xs mt-0.5">{link.subtitle}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-brand-gold-dark group-hover:translate-x-1 transition-transform shrink-0 ml-3" />
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="py-20 bg-brand-navy-deep text-white">
          <div className="container mx-auto px-4">
            <div className="max-w-3xl mx-auto text-center">
              <h2 className="text-3xl md:text-4xl font-bold mb-6">Ready to Get Started?</h2>
              <p className="text-xl mb-8 text-blue-100">
                Free quotes, transparent pricing, all packaging removed, and payment only once you
                are happy with the work.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <Link
                  to="/contact"
                  onClick={() => handleContactClick('cta_quote')}
                  className="inline-flex items-center justify-center px-8 py-4 bg-brand-gold-cta text-brand-navy-deep font-semibold rounded-lg hover:bg-brand-gold-cta-hover transition-colors shadow-md border-2 border-brand-gold-cta hover:border-brand-gold-cta-hover"
                >
                  Get a Free Quote
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Link>
                <CallButton size="lg" pageSection={`${content.slug}_cta`} />
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
};

export default ServiceLandingPage;
