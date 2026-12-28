import React from 'react';
import { Link } from 'react-router-dom';
import { Head } from 'vite-react-ssg';
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Home as HomeIcon,
  MapPin,
  PackageCheck,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import EnhancedLocalBusinessSchema from '../../components/seo/EnhancedLocalBusinessSchema';
import LocationServiceSchema from '../../components/seo/LocationServiceSchema';
import FAQSchema from '../../components/seo/FAQSchema';
import BreadcrumbSchema from '../../components/seo/BreadcrumbSchema';
import Breadcrumbs from '../../components/ui/Breadcrumbs';
import Header from '../../components/layout/Header';
import Footer from '../../components/layout/Footer';
import CallButton from '../../components/ui/CallButton';
import Testimonials from '../../components/sections/Testimonials';
import { trackEvent } from '../../utils/analytics';
import { formatPhoneForDisplay } from '../../services/communicationService';
import { useBusinessLoaderData } from '../../hooks/useBusinessLoaderData';
import { PRIMARY_SERVICES } from '../../constants/localSEO';
import {
  SITE_URL,
  type ServiceLocation,
  getNearbyLocations,
  locationLabel,
  locationPath,
  locationUrl,
} from '../../constants/serviceLocations';
import { SERVICE_LANDING_PAGES } from '../../constants/serviceLandingPages';
import { usePageH1, usePageH2s } from '../../hooks/usePageHeadings';
import { cityPageH2s } from '../../constants/pageH2s';

// One distinct icon per card, picked by position, so a row of cards doesn't
// repeat the same mark.
const HIGHLIGHT_ICONS = [ShieldCheck, Wrench, Clock, MapPin, PackageCheck, CalendarCheck];

interface ServiceAreaPageProps {
  location: ServiceLocation;
}

const CORE_SERVICE_LINKS = [
  {
    href: '/services/furniture-assembly',
    title: 'Furniture Assembly',
    subtitle: 'IKEA, Wayfair, Target, Walmart, Amazon and every other flat-pack brand.',
  },
  {
    href: '/services/tv-mounting',
    title: 'TV Mounting',
    subtitle: 'Secure installation on drywall, plaster, brick and stone, with cable management.',
  },
  ...SERVICE_LANDING_PAGES.map((page) => ({
    href: `/services/${page.slug}`,
    title: page.navLabel,
    subtitle: page.navDescription,
  })),
];

const ServiceAreaPage: React.FC<ServiceAreaPageProps> = ({ location }) => {
  const h1 = usePageH1(`/service-areas/${location.slug}`, location.h1);
  const h2 = usePageH2s(`/service-areas/${location.slug}`, cityPageH2s(location.city));
  const businessData = useBusinessLoaderData();
  const phoneDisplay = formatPhoneForDisplay(
    (businessData?.info?.phone || '+16154034538').replace(/^\+1/, ''),
  );

  const label = locationLabel(location);
  const canonical = locationUrl(location.slug);
  const nearby = getNearbyLocations(location);

  const handleContactClick = (source: string) => {
    trackEvent('contact_click', source, {
      event_category: 'contact',
      event_label: `${source}_${location.slug}`,
      page_section: 'service_area_page',
    });
  };

  return (
    <>
      <Head>
        <title>{location.metaTitle}</title>
        <meta name="description" content={location.metaDescription} />
        <link rel="canonical" href={canonical} />
        <meta property="og:url" content={canonical} />
        <meta property="og:title" content={location.metaTitle} />
        <meta property="og:description" content={location.metaDescription} />
        <meta name="twitter:title" content={location.metaTitle} />
        <meta name="twitter:description" content={location.metaDescription} />
      </Head>

      <EnhancedLocalBusinessSchema businessData={businessData} />
      <LocationServiceSchema
        location={location}
        offers={PRIMARY_SERVICES.map((service) => ({
          name: service.name,
          description: service.description,
          price: service.price,
        }))}
      />
      <FAQSchema faqs={location.faqs} />
      <BreadcrumbSchema
        items={[
          { name: 'Home', url: `${SITE_URL}/` },
          { name: 'Service Areas', url: `${SITE_URL}/service-areas` },
          { name: label, url: canonical },
        ]}
      />

      <Header />

      <main className="min-h-screen">
        <div className="bg-linear-to-br from-blue-50 via-white to-blue-50 pt-22 xl:pt-32 pb-16">
          <div className="container mx-auto px-4">
            <Breadcrumbs
              items={[
                { label: 'Home', href: '/' },
                { label: 'Service Areas', href: '/service-areas' },
                { label: label, href: locationPath(location.slug), current: true },
              ]}
            />

            <div className="max-w-4xl mx-auto text-center mt-8">
              <p className="inline-flex items-center gap-2 text-sm font-semibold text-brand-gold-dark bg-brand-gold-light border border-brand-gold-cta/40 rounded-full px-4 py-1.5 mb-6">
                <MapPin className="w-4 h-4" />
                {location.county}
                {location.isHomeBase && ' · Our home base'}
              </p>
              <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold text-gray-900 mb-6">{h1}</h1>
              <p className="text-xl md:text-2xl text-gray-700 mb-8 leading-relaxed">
                {location.heroSubtitle}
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
                <CallButton size="lg" pageSection={`service_area_hero_${location.slug}`} />
              </div>
              <p className="mt-6 text-sm text-gray-600 flex items-center justify-center gap-2">
                <Clock className="w-4 h-4 text-blue-700" />
                {location.driveTime}
              </p>
            </div>
          </div>
        </div>

        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-3xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-8">
                Furniture Assembly for {label} Homes
              </h2>
              {location.intro.map((paragraph, index) => (
                <p key={index} className="text-lg text-gray-700 leading-relaxed mb-6">
                  {paragraph}
                </p>
              ))}
              <p className="text-base text-gray-600">
                Serving ZIP {location.zipCodes.length > 1 ? 'codes' : 'code'}{' '}
                <span className="font-semibold text-gray-800">
                  {location.zipCodes.join(', ')}
                </span>{' '}
                and the surrounding {location.county} area. Call or text{' '}
                <a
                  href={`tel:${businessData?.info?.phone || '+16154034538'}`}
                  className="text-brand-navy font-semibold hover:text-brand-navy-dark"
                >
                  {phoneDisplay}
                </a>{' '}
                for a free quote.
              </p>
            </div>
          </div>
        </section>

        <section className="py-16 bg-gray-50">
          <div className="container mx-auto px-4">
            <div className="max-w-6xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4 text-center">
                Why {location.city} Homeowners Call Us
              </h2>
              <p className="text-lg text-gray-700 mb-12 text-center max-w-2xl mx-auto">
                Every town we serve has its own housing stock and its own quirks. Here is what
                that means in {location.city}.
              </p>
              <div className="grid md:grid-cols-3 gap-8">
                {location.highlights.map((highlight, index) => {
                  const HighlightIcon = HIGHLIGHT_ICONS[index % HIGHLIGHT_ICONS.length];
                  return (
                    <div key={index} className="bg-white rounded-lg shadow-md p-6">
                      <div className="inline-flex items-center justify-center w-12 h-12 bg-brand-navy-deep rounded-full mb-4">
                        <HighlightIcon className="w-6 h-6 text-brand-gold-cta" />
                      </div>
                      <h3 className="text-xl font-semibold text-gray-900 mb-2">
                        {highlight.title}
                      </h3>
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
            <div className="max-w-6xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4 text-center">{h2.services}</h2>
              <p className="text-lg text-gray-700 mb-12 text-center max-w-2xl mx-auto">
                Same transparent pricing everywhere we work — no {location.city} surcharge and no
                travel fee.
              </p>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {CORE_SERVICE_LINKS.map((service) => (
                  <Link
                    key={service.href}
                    to={service.href}
                    onClick={() => handleContactClick(`service_${service.href}`)}
                    className="group bg-gray-50 hover:bg-gray-100 border border-gray-200 hover:border-brand-gold-cta rounded-lg p-6 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-lg font-semibold text-gray-900 group-hover:text-brand-navy-deep">
                        {service.title}
                      </h3>
                      <ArrowRight className="w-5 h-5 text-brand-gold-dark shrink-0 mt-1 group-hover:translate-x-1 transition-transform" />
                    </div>
                    <p className="text-gray-600 text-sm mt-2 leading-relaxed">
                      {service.subtitle}
                    </p>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-brand-navy-deep text-white">
          <div className="container mx-auto px-4">
            <div className="max-w-5xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold mb-4 text-center">{h2.popular}</h2>
              <p className="text-lg text-blue-100 mb-10 text-center max-w-2xl mx-auto">
                The jobs that fill our {location.city} calendar most weeks.
              </p>
              <ul className="grid md:grid-cols-2 gap-4">
                {location.popularServices.map((service, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-3 bg-white/10 border border-white/20 rounded-lg px-5 py-4"
                  >
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-blue-100" />
                    <span className="leading-relaxed">{service}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="py-16 bg-gray-50">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <div className="flex flex-col items-center mb-4">
                <HomeIcon className="w-9 h-9 text-brand-gold-cta mb-3" />
                <h2 className="text-3xl md:text-4xl font-bold text-gray-900 text-center">
                  {location.city} Neighborhoods We Serve
                </h2>
              </div>
              <p className="text-lg text-gray-700 mb-10 text-center">
                We work throughout {label} — these come up most often, but the list is not
                exhaustive. If you are nearby and not listed, just ask.
              </p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {location.neighborhoods.map((neighborhood, index) => (
                  <div
                    key={index}
                    className="bg-white rounded-lg shadow-sm px-4 py-3 text-gray-700 text-sm font-medium text-center"
                  >
                    {neighborhood}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <Testimonials />
          </div>
        </section>

        <section className="py-16 bg-gray-50">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-12 text-center">
                {location.city} Furniture Assembly FAQs
              </h2>
              <div className="space-y-6">
                {location.faqs.map((faq, index) => (
                  <details key={index} className="bg-white rounded-lg shadow-md p-6 group">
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
                  View all frequently asked questions
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {nearby.length > 0 && (
          <section className="py-14 bg-white border-t border-gray-100">
            <div className="container mx-auto px-4">
              <div className="max-w-4xl mx-auto">
                <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-3 text-center">
                  Nearby Areas We Also Serve
                </h2>
                <p className="text-gray-600 text-center mb-8">
                  Not quite in {location.city}? We cover these neighboring communities too.
                </p>
                <div className="grid sm:grid-cols-2 gap-3">
                  {nearby.map((nearbyLocation) => (
                    <Link
                      key={nearbyLocation.slug}
                      to={locationPath(nearbyLocation.slug)}
                      className="group flex items-center justify-between bg-white hover:bg-gray-50 border border-gray-200 hover:border-brand-gold-cta shadow-sm rounded-lg px-5 py-4 transition-colors"
                    >
                      <div>
                        <p className="text-brand-navy-deep font-semibold text-sm">
                          Furniture Assembly in {locationLabel(nearbyLocation)}
                        </p>
                        <p className="text-gray-600 text-xs mt-0.5">{nearbyLocation.county}</p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-brand-gold-dark group-hover:translate-x-1 transition-transform shrink-0 ml-3" />
                    </Link>
                  ))}
                </div>
                <div className="text-center mt-6">
                  <Link
                    to="/service-areas"
                    className="inline-flex items-center text-brand-navy-deep font-semibold hover:text-brand-gold-dark transition-colors"
                  >
                    See all service areas
                    <ArrowRight className="ml-2 w-5 h-5" />
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}

        <section className="py-20 bg-brand-navy-deep text-white">
          <div className="container mx-auto px-4">
            <div className="max-w-3xl mx-auto text-center">
              <h2 className="text-3xl md:text-4xl font-bold mb-6">
                Got Boxes in {location.city}? We will Build Them.
              </h2>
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
                <CallButton size="lg" pageSection={`service_area_cta_${location.slug}`} />
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
};

export default ServiceAreaPage;
