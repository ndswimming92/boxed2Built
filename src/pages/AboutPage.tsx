import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import EnhancedLocalBusinessSchema from '../components/seo/EnhancedLocalBusinessSchema';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';
import { CheckCircle, Users, Clock, Award, ArrowRight } from 'lucide-react';
import CallButton from '../components/ui/CallButton';
import ImageLightbox, { ClickableImage, LightboxImage } from '../components/ui/ImageLightbox';

import { Head } from 'vite-react-ssg';
import { LOCAL_SEO_CONTENT } from '../constants/localSEO';
import { useBusinessLoaderData } from '../hooks/useBusinessLoaderData';
import { MARKETING_IMAGES, HALF_COLUMN_SIZES } from '../constants/marketingImages';
import { usePageH1, usePageH2s } from '../hooks/usePageHeadings';
import { PAGE_H2S } from '../constants/pageH2s';
import { PAGE_H1S } from '../constants/pageH1s';

const AboutPage: React.FC = () => {
  const h1 = usePageH1('/about', PAGE_H1S['/about']);
  const h2 = usePageH2s('/about', PAGE_H2S['/about']);
  const businessData = useBusinessLoaderData();

  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  return (
    <>
      <Head>
        <title>{LOCAL_SEO_CONTENT.about.title}</title>
        <meta name="description" content={LOCAL_SEO_CONTENT.about.description} />
        <link rel="canonical" href="https://boxed2built.com/about" />
        <meta property="og:url" content="https://boxed2built.com/about" />
        <meta property="og:title" content="About Boxed2Built | Nicholas Davidson, Spring Hill TN" />
        <meta property="og:description" content="Meet Nicholas Davidson, founder of Boxed2Built. Professional, family-focused furniture assembly in Spring Hill, TN." />
        <meta name="twitter:title" content="About Boxed2Built | Spring Hill, TN" />
        <meta name="twitter:description" content="Learn about Boxed2Built and owner Nicholas Davidson — trusted furniture assembly for Spring Hill families." />
      </Head>
      <EnhancedLocalBusinessSchema
        businessData={businessData}
        includeReviews={false}
        pageType="about"
      />
      <Header />
      <main className="pt-10 xl:pt-20">
        {/* Page Header */}
        <section className="bg-linear-to-br from-blue-50 to-gray-100 py-12">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto text-center">
              <Breadcrumbs 
                items={[
                  { label: 'Home', href: '/' },
                  { label: 'About', href: '/about', current: true }
                ]}
                className="mb-6"
              />
              
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-gray-900 mb-6">{h1}</h1>
              <p className="text-xl text-gray-600 mb-8">
                Locally owned and trusted for professional furniture assembly in Spring Hill, TN,
  serving nearby communities like Thompson’s Station, Franklin, and Columbia.
              </p>
            </div>
          </div>
        </section>

        {/* About Section */}
        <section className="py-12 bg-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              
              {/* Meet the Owner */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center mb-16">
                <div>
                  <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-6">Meet the Owner</h2>
                  <p className="text-xl text-gray-700 mb-6 font-medium">
                    Hi, I'm Nicholas Davidson, the hands behind Boxed2Built.
                  </p>
                  <p className="text-gray-700 mb-6 leading-relaxed">
                    Ever since I was a kid, I've loved opening a new box of furniture and figuring out how it all fits together. 
                    What started as a fun challenge in my childhood has grown into a passion for helping families feel settled 
                    and stress-free in their homes. Explore our{' '}
                    <a href="/services" className="text-brand-navy hover:text-brand-navy-dark underline font-medium">
                      full range of services
                    </a>{' '}
                    to see how we can help your family.
                  </p>
                  <p className="text-gray-700 mb-6 leading-relaxed">
                    I know what it's like to have a packed schedule and a pile of furniture waiting—and I'm here to make sure 
                    you don't have to choose between your time and your peace of mind.
                  </p>
                  <p className="text-gray-700 leading-relaxed">
                    I take pride in delivering reliable, friendly service with a family-first mindset—because I believe your 
                    home should be a place of rest, not one more thing to assemble.
                  </p>
                </div>
                
                <div className="relative order-first lg:order-none">
                  <ClickableImage
                    src={MARKETING_IMAGES.founderPortrait.src}
                    alt="Nicholas Davidson, owner and founder of Boxed2Built furniture assembly service, smiling outdoors in Spring Hill Tennessee"
                    onOpen={setLightbox}
                  >
                    <img
                      {...MARKETING_IMAGES.founderPortrait}
                      sizes="(max-width: 1024px) 100vw, 500px"
                      alt="Nicholas Davidson, owner and founder of Boxed2Built furniture assembly service, smiling outdoors in Spring Hill Tennessee"
                      className="rounded-lg shadow-lg object-cover w-full aspect-[4/3] lg:aspect-auto h-auto"
                      loading="lazy"
                    />
                  </ClickableImage>
                  {/* Single column below lg, where the image is already full
                      width — the overhang would push this card off the screen. */}
                  <div className="absolute bottom-4 right-4 lg:-bottom-6 lg:-right-6 bg-brand-navy-deep text-white p-4 rounded-lg shadow-lg">
                    <p className="font-semibold">Nicholas Davidson</p>
                    <p className="text-sm text-blue-100">Owner & Founder</p>
                  </div>
                </div>
              </div>

              {/* Mission Statement */}
              <div className="bg-gray-50 border-l-4 border-brand-gold-cta p-8 rounded-lg shadow-md mb-16">
                <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-6 text-center">Our Mission</h2>
                <p className="text-2xl text-brand-navy-deep font-medium text-center italic mb-6">
                  Turning boxes into comfort, one home at a time.
                </p>
                <p className="text-gray-700 leading-relaxed text-center max-w-3xl mx-auto">
                  Boxed2Built was born from a simple love of building. As a kid, I was always the first to tear into a new box 
                  of furniture, lay out the parts, and figure out how to bring it all together. There was something deeply 
                  satisfying about turning a pile of pieces into something useful, sturdy, and ready to enjoy. That feeling 
                  never left—and now, it's the heart of what we do every day.
                </p>
              </div>

              {/* Why We Exist */}
              <div className="mb-16">
                <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-6">Why We Exist</h2>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
                  <div>
                    <p className="text-gray-700 mb-6 leading-relaxed text-lg">
                      Families today are busier than ever. Between work, kids, and the endless to-do list,{' '}
                      <a href="/services" className="text-brand-navy hover:text-brand-navy-dark underline font-medium">
                        furniture assembly
                      </a>{' '}
                      shouldn't be one more thing weighing you down. At Boxed2Built, we step in to take the stress off your
                      shoulders—so you can spend more time making memories and less time making sense of confusing instructions.
                    </p>
                    <p className="text-xl text-brand-navy-deep font-medium italic">
                      We don't just build furniture—we build peace of mind, one piece at a time.
                    </p>
                  </div>
                  <div className="hidden sm:block">
                    <ClickableImage
                      src={MARKETING_IMAGES.timeForWhatMatters.src}
                      alt="Family enjoying time together while Boxed2Built handles furniture assembly"
                      onOpen={setLightbox}
                    >
                      <img
                        {...MARKETING_IMAGES.timeForWhatMatters}
                        sizes={HALF_COLUMN_SIZES}
                        alt="Family enjoying time together while Boxed2Built handles furniture assembly"
                        className="rounded-xl shadow-lg w-full h-auto object-cover"
                        loading="lazy"
                      />
                    </ClickableImage>
                  </div>
                </div>
              </div>

              {/* What You Can Expect */}
              <div className="mb-16">
                <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-8">{h2.expect}</h2>
                <p className="text-gray-700 mb-6 leading-relaxed">
                  We believe transparency builds trust. From the moment you book to the final walkthrough, we keep you informed and comfortable.{' '}
                  <a href="/faq#build-day-process" className="text-brand-navy hover:text-brand-navy-dark underline font-medium">
                    Learn about our assembly day process
                  </a>{' '}
                  to see exactly how we work with families in Spring Hill.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-brand-gold-cta">
                    <div className="flex items-center mb-3">
                      <div className="w-12 h-12 bg-brand-navy-deep rounded-full flex items-center justify-center mr-4">
                        <Award className="text-brand-gold-cta" size={24} />
                      </div>
                      <h3 className="text-base font-semibold text-gray-900">Professional Service</h3>
                    </div>
                    <p className="text-gray-700">From someone who actually enjoys the process and takes pride in quality work</p>
                  </div>
                  
                  <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-brand-gold-cta">
                    <div className="flex items-center mb-3">
                      <div className="w-12 h-12 bg-brand-navy-deep rounded-full flex items-center justify-center mr-4">
                        <Clock className="text-brand-gold-cta" size={24} />
                      </div>
                      <h3 className="text-base font-semibold text-gray-900">Punctual & Reliable</h3>
                    </div>
                    <p className="text-gray-700">Scheduling that respects your time and commitments</p>
                  </div>
                  
                  <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-brand-gold-cta">
                    <div className="flex items-center mb-3">
                      <div className="w-12 h-12 bg-brand-navy-deep rounded-full flex items-center justify-center mr-4">
                        <CheckCircle className="text-brand-gold-cta" size={24} />
                      </div>
                      <h3 className="text-base font-semibold text-gray-900">Clean & Tidy</h3>
                    </div>
                    <p className="text-gray-700">Your space will look better than we found it</p>
                  </div>
                  
                  <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-brand-gold-cta">
                    <div className="flex items-center mb-3">
                      <div className="w-12 h-12 bg-brand-navy-deep rounded-full flex items-center justify-center mr-4">
                        <Users className="text-brand-gold-cta" size={24} />
                      </div>
                      <h3 className="text-base font-semibold text-gray-900">Family-Focused</h3>
                    </div>
                    <p className="text-gray-700">We treat your home with the care we'd want in ours</p>
                  </div>
                </div>
              </div>

              {/* Serving Our Community */}
              <div className="bg-gray-50 p-8 rounded-lg shadow-md">
                <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-6 text-center">{h2.community}</h2>

                <div className="hidden sm:block max-w-md mx-auto mb-8">
                  <ClickableImage
                    src={MARKETING_IMAGES.nurseryAssembly.src}
                    alt="Professional nursery furniture assembly by Boxed2Built - crib and dresser setup"
                    onOpen={setLightbox}
                  >
                    <img
                      {...MARKETING_IMAGES.nurseryAssembly}
                      sizes={HALF_COLUMN_SIZES}
                      alt="Professional nursery furniture assembly by Boxed2Built - crib and dresser setup"
                      className="rounded-xl shadow-md w-full h-auto object-cover"
                      loading="lazy"
                    />
                  </ClickableImage>
                </div>

                <p className="text-gray-700 leading-relaxed text-center max-w-3xl mx-auto mb-8">
                  Based in Spring Hill, TN, we proudly serve local families in the surrounding area with honest work and
                  a helpful attitude. Whether it's a single chair or a whole nursery setup, we're here to make your life
                  a little easier—and your home a lot more comfortable. Browse our{' '}
                  <a href="/gallery" className="text-brand-navy hover:text-brand-navy-dark underline font-medium">
                    completed project gallery
                  </a>{' '}
                  to see real results from real Spring Hill families.
                </p>

                {/* Service Areas List */}
                <div className="max-w-2xl mx-auto">
                  <h3 className="text-xl font-semibold text-gray-900 mb-4 text-center">Primary Service Areas</h3>
                  <div className="grid grid-cols-2 gap-4 mb-6">
                    {[
                      'Spring Hill, TN',
                      'Columbia, TN',
                      'Franklin, TN',
                      'Thompson\'s Station',
                      'Brentwood, TN',
                      'Nashville Metro'
                    ].map((area, index) => (
                      <div key={index} className="flex items-center justify-center bg-white p-3 rounded-lg shadow-sm">
                        <CheckCircle size={16} className="text-brand-navy-deep mr-2" />
                        <span className="text-sm font-medium text-gray-700">{area}</span>
                      </div>
                    ))}
                  </div>
                  <div className="p-4 bg-white rounded-lg shadow-sm">
                    <p className="text-gray-700 leading-relaxed">
                      <strong className="text-gray-900">Not sure if we serve your area?</strong> We're expanding our service coverage regularly!
                      Contact us to check if we can help with your furniture assembly project.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Related Services */}
        <section className="py-10 bg-white border-t border-gray-100">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <p className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-5 text-center">
                Our Services
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <a
                  href="/services/furniture-assembly"
                  className="group flex items-start gap-4 bg-white hover:bg-gray-50 border border-gray-200 hover:border-brand-gold-cta shadow-sm rounded-lg px-5 py-4 transition-colors"
                >
                  <div className="flex-1">
                    <p className="text-brand-navy-deep font-semibold text-sm mb-1">Furniture Assembly</p>
                    <p className="text-gray-600 text-xs">IKEA, Target, Walmart &amp; more</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-brand-gold-dark mt-0.5 group-hover:translate-x-1 transition-transform shrink-0" />
                </a>
                <a
                  href="/services/tv-mounting"
                  className="group flex items-start gap-4 bg-white hover:bg-gray-50 border border-gray-200 hover:border-brand-gold-cta shadow-sm rounded-lg px-5 py-4 transition-colors"
                >
                  <div className="flex-1">
                    <p className="text-brand-navy-deep font-semibold text-sm mb-1">TV Mounting</p>
                    <p className="text-gray-600 text-xs">All sizes &amp; wall types</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-brand-gold-dark mt-0.5 group-hover:translate-x-1 transition-transform shrink-0" />
                </a>
                <a
                  href="/services"
                  className="group flex items-start gap-4 bg-white hover:bg-gray-50 border border-gray-200 hover:border-brand-gold-cta shadow-sm rounded-lg px-5 py-4 transition-colors"
                >
                  <div className="flex-1">
                    <p className="text-brand-navy-deep font-semibold text-sm mb-1">All Services &amp; Pricing</p>
                    <p className="text-gray-600 text-xs">Transparent, no hidden fees</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-brand-gold-dark mt-0.5 group-hover:translate-x-1 transition-transform shrink-0" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Service Guarantee */}
        <section className="py-12 bg-brand-navy-deep text-white">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto text-center">
              <h2 className="text-2xl md:text-3xl font-bold mb-6">Ready to Get Started?</h2>
              <p className="text-xl text-blue-50 mb-8">
                Let Nicholas and the Boxed2Built team take the stress out of furniture assembly for your Spring Hill area home.
              </p>
              
              <div className="flex flex-col sm:flex-row gap-4 justify-center mb-6">
                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center px-8 py-4 bg-brand-gold-cta text-brand-navy-deep font-semibold rounded-lg hover:bg-brand-gold-cta-hover transition-colors shadow-md border-2 border-brand-gold-cta hover:border-brand-gold-cta-hover"
                >
                  Get a Free Quote
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Link>
                <CallButton size="lg" pageSection="about_page_cta" />
              </div>
              
              <p className="text-xs text-blue-50 font-medium">
                By submitting any request, you agree to our Terms of Service
              </p>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <ImageLightbox image={lightbox} onClose={() => setLightbox(null)} />
    </>
  );
};

export default AboutPage;
