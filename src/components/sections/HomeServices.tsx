import React, { useState } from 'react';
import { Wrench, Clock, CheckCircle } from 'lucide-react';
import InternalLink from '../ui/InternalLink';
import ImageLightbox, { ClickableImage, LightboxImage } from '../ui/ImageLightbox';
import { MARKETING_IMAGES, HALF_COLUMN_SIZES } from '../../constants/marketingImages';
import { usePageH2s } from '../../hooks/usePageHeadings';
import { PAGE_H2S } from '../../constants/pageH2s';

const HomeServices: React.FC = () => {
  const h2 = usePageH2s('/', PAGE_H2S['/']);
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  return (
    <section className="py-12 bg-white">
      <div className="container mx-auto px-4">
        <div className="text-center mb-10">
          <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mb-4">{h2.why}</h2>
          <p className="text-gray-600 max-w-2xl mx-auto text-lg">
            Professional furniture assembly service that saves you time and eliminates the frustration
            of DIY furniture projects.
          </p>
        </div>

        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-10 items-center">
          <div className="hidden sm:block lg:col-span-2 order-2 lg:order-1">
            <ClickableImage
              src={MARKETING_IMAGES.livingRoomAssembly.src}
              alt="Professional living room furniture assembly by Boxed2Built in Spring Hill, TN"
              onOpen={setLightbox}
            >
              <img
                {...MARKETING_IMAGES.livingRoomAssembly}
                sizes={HALF_COLUMN_SIZES}
                alt="Professional living room furniture assembly by Boxed2Built in Spring Hill, TN"
                className="rounded-xl shadow-lg w-full h-auto object-cover"
                loading="lazy"
              />
            </ClickableImage>
          </div>

          <ImageLightbox image={lightbox} onClose={() => setLightbox(null)} />

          <div className="lg:col-span-3 order-1 lg:order-2 grid grid-cols-1 gap-8">
            <div className="text-center lg:text-left">
              <div className="w-14 h-14 bg-brand-navy-deep rounded-full flex items-center justify-center mx-auto lg:mx-0 mb-3">
                <Wrench className="text-brand-gold-cta" size={28} />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Expert Assembly</h3>
              <p className="text-gray-700 text-sm">
                Professional assembly for IKEA, Target, Walmart, and all major furniture brands.
                We handle everything from simple chairs to complex bedroom sets. Learn more about our{' '}
                <InternalLink href="/services/furniture-assembly" trackingCategory="services_section">
                  furniture assembly service
                </InternalLink>{' '}
                or{' '}
                <InternalLink href="/services/tv-mounting" trackingCategory="services_section">
                  TV mounting
                </InternalLink>.
              </p>
            </div>

            <div className="text-center lg:text-left">
              <div className="w-14 h-14 bg-brand-navy-deep rounded-full flex items-center justify-center mx-auto lg:mx-0 mb-3">
                <Clock className="text-brand-gold-cta" size={28} />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Save Your Time</h3>
              <p className="text-gray-700 text-sm">
                Skip the hours of frustration and confusing instructions. We'll have your furniture
                assembled quickly and correctly while you focus on what matters most. See our{' '}
                <InternalLink href="/services" trackingCategory="services_section">
                  transparent pricing
                </InternalLink>{' '}
                for all service types.
              </p>
            </div>

            <div className="text-center lg:text-left">
              <div className="w-14 h-14 bg-brand-navy-deep rounded-full flex items-center justify-center mx-auto lg:mx-0 mb-3">
                <CheckCircle className="text-brand-gold-cta" size={28} />
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Local & Reliable</h3>
              <p className="text-gray-700 text-sm">
                Based in Spring Hill, TN, serving the local community with professional service,
                transparent pricing, and satisfaction guaranteed. Learn more{' '}
                <InternalLink href="/about" trackingCategory="services_section">
                  about our commitment
                </InternalLink>{' '}
                to Tennessee families, or{' '}
                <InternalLink href="/gallery" trackingCategory="services_section">
                  view our past work
                </InternalLink>.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HomeServices;