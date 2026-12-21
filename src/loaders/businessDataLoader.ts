import { createClient } from '@supabase/supabase-js';
import { CompleteBusinessData } from '../lib/supabase';
import {
  BUSINESS_INFO,
  ADDRESS_INFO,
  SERVICE_AREAS,
  PRIMARY_SERVICES,
  BUSINESS_HOURS,
  PAYMENT_METHODS,
  SOCIAL_MEDIA_URLS,
  CUSTOMER_REVIEWS
} from '../constants/localSEO';

export function buildFallbackData(): CompleteBusinessData {
  return {
    info: {
      id: 'fallback',
      name: BUSINESS_INFO.name,
      alternate_name: `${BUSINESS_INFO.name} Furniture Assembly`,
      description: 'Professional furniture assembly and handyman services in Spring Hill, TN. Expert IKEA, Target, Walmart assembly.',
      slogan: BUSINESS_INFO.slogan,
      phone: BUSINESS_INFO.phone,
      email: BUSINESS_INFO.email,
      website: BUSINESS_INFO.website,
      founded_year: BUSINESS_INFO.yearEstablished,
      founder_name: BUSINESS_INFO.founder,
      price_range: BUSINESS_INFO.priceRange,
      currencies_accepted: 'USD',
      logo_url: 'https://boxed2built.com/boxed2built_logo.png',
      image_url: 'https://boxed2built.com/boxed2built_logo.png',
      total_client_hours_saved: 67.3,
      hours_counter_duration_ms: null,
      hours_counter_frame_ms: null,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    },
    address: {
      id: 'fallback',
      business_id: 'fallback',
      street_address: ADDRESS_INFO.streetAddress,
      address_locality: ADDRESS_INFO.addressLocality,
      address_region: ADDRESS_INFO.addressRegion,
      postal_code: ADDRESS_INFO.postalCode,
      address_country: ADDRESS_INFO.addressCountry,
      latitude: parseFloat(ADDRESS_INFO.coordinates.latitude),
      longitude: parseFloat(ADDRESS_INFO.coordinates.longitude),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    },
    serviceAreas: SERVICE_AREAS.map((area, index) => ({
      id: `fallback-${index}`,
      business_id: 'fallback',
      city_name: area.split(',')[0].trim(),
      region: 'TN',
      country: 'US',
      postal_codes: null,
      latitude: null,
      longitude: null,
      radius_miles: 15,
      priority: index + 1,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })),
    services: PRIMARY_SERVICES.map((service, index) => ({
      id: `fallback-${index}`,
      business_id: 'fallback',
      name: service.name,
      description: service.description,
      category: 'Furniture Assembly',
      base_price: parseFloat(service.price),
      min_price: null,
      max_price: null,
      price_range_description: null,
      included_items: null,
      price_currency: 'USD',
      duration_minutes: null,
      is_featured: index < 5,
      display_order: index,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })),
    businessHours: BUSINESS_HOURS.structured.map((hours, index) => ({
      id: `fallback-${index}`,
      business_id: 'fallback',
      day_of_week: Array.isArray(hours.dayOfWeek) ? hours.dayOfWeek.join(', ') : hours.dayOfWeek,
      opens: hours.opens,
      closes: hours.closes,
      is_closed: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })),
    paymentMethods: PAYMENT_METHODS.map((method, index) => ({
      id: `fallback-${index}`,
      business_id: 'fallback',
      method_name: method,
      is_active: true,
      display_order: index,
      created_at: new Date().toISOString()
    })),
    socialMedia: SOCIAL_MEDIA_URLS.map((url, index) => {
      let platform = 'Unknown';
      if (url.includes('facebook')) platform = 'Facebook';
      if (url.includes('instagram')) platform = 'Instagram';
      if (url.includes('youtube')) platform = 'YouTube';
      return {
        id: `fallback-${index}`,
        business_id: 'fallback',
        platform,
        profile_url: url,
        is_active: true,
        display_order: index,
        created_at: new Date().toISOString()
      };
    }),
    reviews: CUSTOMER_REVIEWS.map((review, index) => ({
      id: `fallback-${index}`,
      business_id: 'fallback',
      author_name: review.author,
      review_body: review.reviewBody,
      rating_value: review.ratingValue,
      date_published: review.datePublished,
      // A star-only rating has nothing to feature, so featuring starts at the
      // first entry that carries text.
      is_featured: review.reviewBody.trim().length > 0 && index < 4,
      is_verified: true,
      show_in_header: false,
      job_completion_id: null,
      source: 'manual',
      collected_at_completion: false,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    })),
    attributes: []
  };
}

async function fetchBusinessDataAtBuildTime(): Promise<CompleteBusinessData> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn('[SSG] Missing Supabase env vars, using fallback data');
    return buildFallbackData();
  }

  const client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const { data: businessInfo, error: infoError } = await client
      .from('business_info')
      .select('*')
      .eq('is_active', true)
      .maybeSingle();

    if (infoError) throw infoError;
    if (!businessInfo) return buildFallbackData();

    const [
      { data: address },
      { data: serviceAreas },
      { data: services },
      { data: businessHours },
      { data: paymentMethods },
      { data: socialMedia },
      { data: reviews },
      { data: attributes },
      { data: completedJobs },
      { data: pageHeadings, error: headingsError }
    ] = await Promise.all([
      client.from('business_address').select('*').eq('business_id', businessInfo.id).maybeSingle(),
      client.from('service_areas').select('*').eq('business_id', businessInfo.id).eq('is_active', true).order('priority', { ascending: true }),
      client.from('services').select('*').eq('business_id', businessInfo.id).eq('is_active', true).order('display_order', { ascending: true }),
      client.from('business_hours').select('*').eq('business_id', businessInfo.id),
      client.from('payment_methods').select('*').eq('business_id', businessInfo.id).eq('is_active', true).order('display_order', { ascending: true }),
      client.from('social_media').select('*').eq('business_id', businessInfo.id).eq('is_active', true).order('display_order', { ascending: true }),
      client.from('customer_reviews').select('*').eq('business_id', businessInfo.id).eq('is_active', true).order('date_published', { ascending: false }),
      client.from('business_attributes').select('*').eq('business_id', businessInfo.id),
      client.from('jobs').select('hours_worked').eq('business_id', businessInfo.id).eq('is_active', true).eq('is_test', false).not('date_completed', 'is', null),
      client.from('page_heading_options').select('page_path, slot, heading').eq('organization_id', businessInfo.organization_id).eq('is_live', true)
    ]);

    if (headingsError) {
      console.warn('[SSG] Could not read page headings, using the built-in ones:', headingsError.message);
    }

    // Calculate live hours saved from completed jobs (overrides the stored field)
    const liveHoursSaved = (completedJobs || []).reduce(
      (sum: number, job: { hours_worked: number | null }) => sum + (job.hours_worked || 0),
      0
    );
    if (liveHoursSaved > 0) {
      businessInfo.total_client_hours_saved = Math.round(liveHoursSaved * 10) / 10;
    }

    const dayOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const sortedBusinessHours = (businessHours || []).sort((a: { day_of_week: string }, b: { day_of_week: string }) => {
      return dayOrder.indexOf(a.day_of_week) - dayOrder.indexOf(b.day_of_week);
    });

    return {
      info: businessInfo,
      address: address || null,
      serviceAreas: serviceAreas || [],
      services: services || [],
      businessHours: sortedBusinessHours,
      paymentMethods: paymentMethods || [],
      socialMedia: socialMedia || [],
      reviews: reviews || [],
      attributes: attributes || [],
      pageHeadings: pageHeadings || []
    };
  } catch (err) {
    console.warn('[SSG] Error fetching business data, using fallback:', err);
    return buildFallbackData();
  }
}

export async function businessDataLoader() {
  const data = await fetchBusinessDataAtBuildTime();
  return { businessData: data };
}
