import { Head } from 'vite-react-ssg';
import React from 'react';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';
import PrivacyPolicy, { PrivacyPolicyTitle } from '../components/sections/PrivacyPolicy';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import { LOCAL_SEO_CONTENT } from '../constants/localSEO';

const PrivacyPolicyPage: React.FC = () => {

  return (
    <>
      <Head>
        <title>{LOCAL_SEO_CONTENT.privacyPolicy.title}</title>
        <meta name="description" content={LOCAL_SEO_CONTENT.privacyPolicy.description} />
        <link rel="canonical" href="https://boxed2built.com/privacy-policy" />
        <meta property="og:url" content="https://boxed2built.com/privacy-policy" />
        <meta property="og:title" content="Boxed2Built Privacy Policy" />
        <meta property="og:description" content="Read the Boxed2Built privacy policy for furniture assembly services and website usage." />
        <meta name="twitter:title" content="Privacy Policy | Boxed2Built" />
        <meta name="twitter:description" content="Learn how Boxed2Built handles personal information." />
      </Head>
      <Header />
      <main className="pt-10 xl:pt-20">
        <section className="py-12 bg-linear-to-br from-blue-50 to-gray-100">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto text-center">
              <Breadcrumbs
                items={[
                  { label: 'Home', href: '/' },
                  { label: 'Privacy Policy', href: '/privacy-policy', current: true },
                ]}
                className="mb-6"
              />
              <PrivacyPolicyTitle centered />
            </div>
          </div>
        </section>
        <PrivacyPolicy showTitle={false} />
        <section className="py-8 bg-gray-50 border-t border-gray-200">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto text-center">
              <p className="text-gray-600 mb-3">
                Questions about our privacy practices? We're happy to help.
              </p>
              <div className="flex flex-wrap justify-center gap-4 text-sm">
                <a href="/contact" className="text-brand-navy hover:text-brand-navy-dark font-medium underline">Contact Us</a>
                <span className="text-gray-400">•</span>
                <a href="/terms-of-service" className="text-brand-navy hover:text-brand-navy-dark font-medium underline">Terms of Service</a>
                <span className="text-gray-400">•</span>
                <a href="/services" className="text-brand-navy hover:text-brand-navy-dark font-medium underline">Our Services</a>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
};

export default PrivacyPolicyPage;
