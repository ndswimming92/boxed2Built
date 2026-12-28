import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Shield, Trash2, Home, ArrowRight } from 'lucide-react';
import EnhancedLocalBusinessSchema from '../../components/seo/EnhancedLocalBusinessSchema';
import FAQSchema from '../../components/seo/FAQSchema';
import BreadcrumbSchema from '../../components/seo/BreadcrumbSchema';
import ServiceSchema from '../../components/seo/ServiceSchema';
import ImageLightbox, { ClickableImage, LightboxImage } from '../../components/ui/ImageLightbox';
import Breadcrumbs from '../../components/ui/Breadcrumbs';
import Header from '../../components/layout/Header';
import Footer from '../../components/layout/Footer';
import { BookingTextLink } from '../../components/sections/BookingCallout';
import CallButton from '../../components/ui/CallButton';
import Testimonials from '../../components/sections/Testimonials';
import { trackEvent } from '../../utils/analytics';
import { Head } from 'vite-react-ssg';
import { formatPhoneForDisplay } from '../../services/communicationService';
import { LOCAL_SEO_CONTENT, PRIMARY_SERVICES, FAQ_CONTENT } from '../../constants/localSEO';
import { useBusinessLoaderData } from '../../hooks/useBusinessLoaderData';
import { SERVICE_LOCATIONS, locationLabel, locationPath } from '../../constants/serviceLocations';
import { MARKETING_IMAGES, HALF_COLUMN_SIZES } from '../../constants/marketingImages';
import { usePageH1, usePageH2s } from '../../hooks/usePageHeadings';
import { PAGE_H2S } from '../../constants/pageH2s';
import { PAGE_H1S } from '../../constants/pageH1s';

const FurnitureAssemblyPage: React.FC = () => {
  const h1 = usePageH1('/services/furniture-assembly', PAGE_H1S['/services/furniture-assembly']);
  const h2 = usePageH2s('/services/furniture-assembly', PAGE_H2S['/services/furniture-assembly']);
  const businessData = useBusinessLoaderData();
  const phoneDisplay = formatPhoneForDisplay((businessData?.info?.phone || '+16154034538').replace(/^\+1/, ''));

  const commonQuestions = FAQ_CONTENT.find(cat => cat.category === "Common Questions")?.questions || [];
  const servicesAndPricing = FAQ_CONTENT.find(cat => cat.category === "Services & Pricing")?.questions || [];

  const furnitureAssemblyFAQs = [
    commonQuestions[3],
    commonQuestions[0],
    commonQuestions[2],
    servicesAndPricing[0],
    servicesAndPricing[3],
    servicesAndPricing[4],
  ].filter(Boolean);

  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  const handleContactClick = (source: string) => {
    trackEvent('contact_click', source, {
      event_category: 'contact',
      event_label: `${source}_furniture_assembly`,
      page_section: 'furniture_assembly_page',
    });
  };

  return (
    <>
      <Head>
        <title>{LOCAL_SEO_CONTENT.furnitureAssembly.title}</title>
        <meta name="description" content={LOCAL_SEO_CONTENT.furnitureAssembly.description} />
        <link rel="canonical" href="https://boxed2built.com/services/furniture-assembly" />
        <meta property="og:url" content="https://boxed2built.com/services/furniture-assembly" />
        <meta property="og:title" content="Furniture Assembly in Spring Hill, TN | Boxed2Built" />
        <meta property="og:description" content="Stress-free furniture assembly in Spring Hill, TN. IKEA, Target, Walmart and more — we build it right and clean up after." />
        <meta name="twitter:title" content="Furniture Assembly | Boxed2Built Spring Hill, TN" />
        <meta name="twitter:description" content="Professional furniture assembly in Spring Hill, TN — we build it right, clean up, and leave your space ready." />
      </Head>
      <EnhancedLocalBusinessSchema businessData={businessData} />
      <FAQSchema faqs={furnitureAssemblyFAQs} />
      <BreadcrumbSchema items={[
        { name: 'Home', url: 'https://boxed2built.com/' },
        { name: 'Services', url: 'https://boxed2built.com/services' },
        { name: 'Furniture Assembly', url: 'https://boxed2built.com/services/furniture-assembly' },
      ]} />
      <ServiceSchema
        name="Furniture Assembly Service"
        description="Professional furniture assembly for IKEA, Target, Walmart, Wayfair, and Amazon furniture in Spring Hill, TN. Expert assembly with complete cleanup and satisfaction guaranteed."
        url="https://boxed2built.com/services/furniture-assembly"
        serviceType="Furniture Assembly"
        offers={PRIMARY_SERVICES.map(s => ({ name: s.name, description: s.description, price: s.price }))}
      />
      <Header />

      <main className="min-h-screen">
        <div className="bg-linear-to-br from-blue-50 via-white to-blue-50 pt-22 xl:pt-32 pb-16">
          <div className="container mx-auto px-4">
            <Breadcrumbs
              items={[
                { label: 'Home', href: '/' },
                { label: 'Services', href: '/services' },
                { label: 'Furniture Assembly', href: '/services/furniture-assembly', current: true }
              ]}
            />

            <div className="max-w-6xl mx-auto mt-8">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
                <div className="text-center lg:text-left">
                  <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-gray-900 mb-4">{h1}</h1>
                  <p className="text-xl font-medium text-brand-navy-deep mb-4">
                    Got furniture in a box? We build it.
                  </p>
                  <p className="text-base font-medium text-gray-800 mb-4">
                    White-glove furniture assembly: we unbox, build, place it where you want it, and haul away the packaging.
                  </p>
                  <p className="text-lg text-gray-700 mb-8 leading-relaxed">
                    Hire a local furniture assembler for IKEA, Wayfair, Amazon, Target, Walmart, Costco, and more. Flat pack, ready-to-assemble, or anything that came in a box — we handle it from start to finish with no hidden fees.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
                    <Link
                      to="/contact"
                      onClick={() => handleContactClick('hero_quote')}
                      className="inline-flex items-center justify-center px-8 py-4 bg-brand-gold-cta text-brand-navy-deep font-semibold rounded-lg hover:bg-brand-gold-cta-hover transition-colors shadow-md border-2 border-brand-gold-cta hover:border-brand-gold-cta-hover"
                    >
                      Get a Free Quote
                      <ArrowRight className="ml-2 w-5 h-5" />
                    </Link>
                    <CallButton size="lg" pageSection="furniture_assembly_hero" />
                  </div>
                </div>
                <div className="hidden lg:block">
                  <ClickableImage
                    src={MARKETING_IMAGES.bedroomAssembly.src}
                    alt="Professional bedroom furniture assembly - dresser, bed frame, and nightstand built by Boxed2Built"
                    onOpen={setLightbox}
                  >
                    <img
                      {...MARKETING_IMAGES.bedroomAssembly}
                      sizes={HALF_COLUMN_SIZES}
                      alt="Professional bedroom furniture assembly - dresser, bed frame, and nightstand built by Boxed2Built"
                      className="rounded-xl shadow-xl w-full h-auto object-cover"
                      loading="eager"
                    />
                  </ClickableImage>
                </div>
              </div>
            </div>
          </div>
        </div>

        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-6xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-12 text-center">{h2.why}</h2>
              <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
                {[
                  {
                    icon: CheckCircle2,
                    title: 'Expert Assembly',
                    description: 'Professional assembly for all major brands including IKEA, Target, Walmart, Wayfair, and Amazon furniture.'
                  },
                  {
                    icon: Clock,
                    title: 'Fast & Reliable',
                    description: 'Efficient service that respects your time. Most items assembled in 1-3 hours with flexible weekend scheduling.'
                  },
                  {
                    icon: Trash2,
                    title: 'Complete Cleanup',
                    description: 'We remove all packaging materials, boxes, and debris. You enjoy your furniture without any mess.'
                  },
                  {
                    icon: Shield,
                    title: 'Satisfaction Guaranteed',
                    description: 'Quality workmanship backed by our 30-day guarantee: if anything comes loose, we fix it free. We ensure every piece is sturdy, safe, and properly assembled.'
                  }
                ].map((feature, index) => (
                  <div key={index} className="text-center">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-brand-navy-deep rounded-full mb-4">
                      <feature.icon className="w-8 h-8 text-brand-gold-cta" />
                    </div>
                    <h3 className="text-xl font-semibold text-gray-900 mb-2">{feature.title}</h3>
                    <p className="text-gray-600">{feature.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-gray-50">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-8 text-center">{h2.pricing}</h2>
              <p className="text-lg text-gray-700 mb-12 text-center">
                Transparent pricing with no hidden fees. All services include complete assembly, placement, and cleanup.
              </p>
              <div className="grid gap-6">
                {PRIMARY_SERVICES.map((service, index) => (
                  <div key={index} className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow">
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex-1">
                        <h3 className="text-xl font-semibold text-gray-900 mb-2">{service.name}</h3>
                        <p className="text-gray-600">{service.description}</p>
                      </div>
                      <div className="mt-4 sm:mt-0 sm:ml-6 text-right">
                        <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">Starting at</div>
                        <div className="text-3xl font-bold text-brand-navy-deep">${service.price}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-8 text-center">
                <p className="text-gray-600 mb-4">Need multiple items assembled? Ask about our volume discounts.</p>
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

        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-6xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-12 text-center">{h2.process}</h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
                <div className="space-y-8">
                  {[
                    {
                      step: '1',
                      title: 'Schedule Your Service',
                      description: `Call us at ${phoneDisplay} or book online. We offer flexible weekend appointments that work with your schedule.`
                    },
                    {
                      step: '2',
                      title: 'We Arrive On Time',
                      description: "Receive a 30-minute courtesy call before arrival. We bring all professional tools and equipment needed for the job."
                    },
                    {
                      step: '3',
                      title: 'Expert Assembly',
                      description: 'We carefully unbox, assemble, and position your furniture according to manufacturer specifications and your preferences.'
                    },
                    {
                      step: '4',
                      title: 'Quality Inspection',
                      description: 'Every piece is thoroughly checked for stability and safety. We ensure all hardware is properly installed and secure.'
                    },
                    {
                      step: '5',
                      title: 'Complete Cleanup',
                      description: 'We remove all packaging materials, boxes, and debris. Your space is left clean and ready to enjoy.'
                    }
                  ].map((item, index) => (
                    <div key={index} className="flex gap-6">
                      <div className="shrink-0">
                        <div className="w-12 h-12 bg-brand-navy-deep text-brand-gold rounded-full flex items-center justify-center text-xl font-bold">
                          {item.step}
                        </div>
                      </div>
                      <div className="flex-1">
                        <h3 className="text-xl font-semibold text-gray-900 mb-2">{item.title}</h3>
                        <p className="text-gray-600 leading-relaxed">{item.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden lg:block sticky top-24">
                  <ClickableImage
                    src={MARKETING_IMAGES.skipTheBuild.src}
                    alt="Skip the build and enjoy the moments - professional furniture assembly service"
                    onOpen={setLightbox}
                  >
                    <img
                      {...MARKETING_IMAGES.skipTheBuild}
                      sizes={HALF_COLUMN_SIZES}
                      alt="Skip the build and enjoy the moments - professional furniture assembly service"
                      className="rounded-xl shadow-lg w-full h-auto object-cover"
                      loading="lazy"
                    />
                  </ClickableImage>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-brand-navy-deep text-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold mb-8 text-center">{h2.brands}</h2>
              <p className="text-xl text-center mb-12">
                We have experience assembling furniture from all major retailers and brands. If it comes in a box with instructions, we can build it!
              </p>
              <ul className="flex flex-wrap justify-center gap-x-6 gap-y-3">
                {[
                  'IKEA',
                  'Wayfair',
                  'Amazon',
                  'Target',
                  'Walmart',
                  'Costco',
                  'Ashley Furniture',
                  'Pottery Barn',
                  'Crate & Barrel',
                  'Sauder',
                  'Better Homes & Gardens',
                  'Room Essentials',
                  'Threshold',
                  'Mainstays',
                  'Article',
                  'And Many More'
                ].map((brand, index) => (
                  <li key={index} className="flex items-center text-lg font-medium text-blue-50">
                    <span className="mr-2 text-brand-gold-cta" aria-hidden="true">•</span>
                    {brand}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* What We Assemble */}
        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4 text-center">{h2.items}</h2>
              <p className="text-lg text-gray-600 text-center mb-10">
                If it came in a box with instructions, we can build it — from nursery cribs to backyard playsets.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {[
                  { item: 'Cribs & Nursery Sets', note: 'Safety-first assembly' },
                  { item: 'Bed Frames', note: 'All sizes & styles' },
                  { item: 'Dressers & Armoires', note: 'IKEA PAX & more' },
                  { item: 'Desks & Office Furniture', note: 'Home & standing desks' },
                  { item: 'Bookshelves & Storage', note: 'KALLAX, BILLY & more' },
                  { item: 'Dining Tables & Chairs', note: 'Indoor & outdoor' },
                  { item: 'TV Stands & Media Centers', note: 'Any brand' },
                  { item: 'Patio & Outdoor Furniture', note: 'Lounge sets, grills' },
                  { item: 'Playsets & Swing Sets', note: 'Backyard builds' },
                  { item: 'Coffee & End Tables', note: 'Living room ready' },
                  { item: 'Wardrobes & Closet Systems', note: 'Full configurations' },
                  { item: 'Exercise Equipment', note: 'Treadmills, weights' },
                ].map(({ item, note }, index) => (
                  <div key={index} className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                    <p className="font-semibold text-gray-900 text-sm">{item}</p>
                    <p className="text-xs text-blue-600 mt-1">{note}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="py-16 bg-gray-50">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <div className="flex flex-col items-center mb-8">
                <Home className="w-10 h-10 text-blue-700 mb-3" />
                <h2 className="text-3xl md:text-4xl font-bold text-gray-900 text-center">
                  Service Areas
                </h2>
              </div>
              <p className="text-lg text-gray-700 mb-8 text-center">
                Proudly serving Spring Hill and surrounding communities in Tennessee
              </p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-center">
                {SERVICE_LOCATIONS.map((location) => (
                  <Link
                    key={location.slug}
                    to={locationPath(location.slug)}
                    className="bg-white rounded-lg shadow p-4 text-gray-700 hover:text-blue-800 hover:shadow-md font-medium transition-all"
                  >
                    {locationLabel(location)}
                  </Link>
                ))}
              </div>
              <p className="text-center mt-6">
                <Link
                  to="/service-areas"
                  className="inline-flex items-center text-brand-navy-deep font-semibold hover:text-brand-gold-dark transition-colors"
                >
                  See all service areas
                </Link>
              </p>
              <p className="text-center text-gray-600 mt-8">
                Not sure if we serve your area? <Link to="/contact" className="text-brand-navy-deep hover:text-brand-gold-dark font-semibold">Contact us</Link> to find out!
              </p>
            </div>
          </div>
        </section>

        <section className="py-16 bg-white">
          <div className="container mx-auto px-4">
            <Testimonials />
          </div>
        </section>

        {furnitureAssemblyFAQs.length > 0 && (
          <section className="py-16 bg-gray-50">
            <div className="container mx-auto px-4">
              <div className="max-w-4xl mx-auto">
                <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-12 text-center">
                  Frequently Asked Questions
                </h2>
                <div className="space-y-6">
                  {furnitureAssemblyFAQs.map((faq, index) => (
                    <details key={index} className="bg-white rounded-lg shadow-md p-6 group">
                      <summary className="flex items-center justify-between cursor-pointer list-none">
                        <h3 className="text-lg font-semibold text-gray-900 pr-4">{faq.question}</h3>
                        <ArrowRight className="w-5 h-5 text-gray-400 group-open:rotate-90 transition-transform shrink-0" />
                      </summary>
                      <div className="mt-4 text-gray-600 leading-relaxed">
                        {faq.answer}
                      </div>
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
        )}

        <section className="py-10 bg-white border-t border-gray-100">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <p className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4 text-center">
                Explore More
              </p>
              <div className="grid sm:grid-cols-2 gap-3 max-w-2xl mx-auto">
                <Link
                  to="/services/tv-mounting"
                  className="group flex items-center justify-between bg-white hover:bg-gray-50 border border-gray-200 hover:border-brand-gold-cta shadow-sm rounded-lg px-5 py-4 transition-colors"
                >
                  <div>
                    <p className="text-brand-navy-deep font-semibold text-sm">Professional TV Mounting</p>
                    <p className="text-gray-600 text-xs mt-0.5">All sizes, wall types &amp; cable management</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-brand-gold-dark group-hover:translate-x-1 transition-transform shrink-0 ml-3" />
                </Link>
                <Link
                  to="/gallery"
                  className="group flex items-center justify-between bg-white hover:bg-gray-50 border border-gray-200 hover:border-brand-gold-cta shadow-sm rounded-lg px-5 py-4 transition-colors"
                >
                  <div>
                    <p className="text-brand-navy-deep font-semibold text-sm">See Our Completed Projects</p>
                    <p className="text-gray-600 text-xs mt-0.5">Browse our furniture assembly gallery</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-brand-gold-dark group-hover:translate-x-1 transition-transform shrink-0 ml-3" />
                </Link>
                <Link
                  to="/about"
                  className="group flex items-center justify-between bg-white hover:bg-gray-50 border border-gray-200 hover:border-brand-gold-cta shadow-sm rounded-lg px-5 py-4 transition-colors"
                >
                  <div>
                    <p className="text-brand-navy-deep font-semibold text-sm">About Our Team</p>
                    <p className="text-gray-600 text-xs mt-0.5">Meet the experts behind Boxed2Built</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-brand-gold-dark group-hover:translate-x-1 transition-transform shrink-0 ml-3" />
                </Link>
                <Link
                  to="/gift-cards"
                  className="group flex items-center justify-between bg-white hover:bg-gray-50 border border-gray-200 hover:border-brand-gold-cta shadow-sm rounded-lg px-5 py-4 transition-colors"
                >
                  <div>
                    <p className="text-brand-navy-deep font-semibold text-sm">Gift Cards Available</p>
                    <p className="text-gray-600 text-xs mt-0.5">Give the gift of professional assembly</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-brand-gold-dark group-hover:translate-x-1 transition-transform shrink-0 ml-3" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="py-20 bg-brand-navy-deep text-white">
          <div className="container mx-auto px-4">
            <div className="max-w-3xl mx-auto text-center">
              <h2 className="text-3xl md:text-4xl font-bold mb-6">
                Ready to Get Started?
              </h2>
              <p className="text-xl mb-8 text-blue-100">
                Skip the frustration of DIY assembly. Let our professionals handle your furniture assembly in Spring Hill, TN. Free quotes, flexible scheduling, and satisfaction guaranteed.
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
                <CallButton size="lg" pageSection="furniture_assembly_cta" />
              </div>

              <BookingTextLink pageSection="furniture_assembly_cta" tone="light" className="mt-6" />
            </div>
          </div>
        </section>
      </main>

      <Footer />
      <ImageLightbox image={lightbox} onClose={() => setLightbox(null)} />
    </>
  );
};

export default FurnitureAssemblyPage;
