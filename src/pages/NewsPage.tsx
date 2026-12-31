import React, { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Head } from 'vite-react-ssg';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ExternalLink, Newspaper } from 'lucide-react';
import Breadcrumbs from '../components/ui/Breadcrumbs';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';
import CallButton from '../components/ui/CallButton';
import NewsScrollBar from '../components/ui/NewsScrollBar';
import NewsTopicMenu from '../components/ui/NewsTopicMenu';
import SaleFilters from '../components/ui/SaleFilters';
import SalesSubscribeButton from '../components/ui/SalesSubscribeButton';
import { LOCAL_SEO_CONTENT } from '../constants/localSEO';
import { getPublishedNews, getSaleFilterOptions } from '../services/newsService';
import { trackEvent } from '../utils/analytics';
import { loadSnapshot, saveSnapshot } from '../utils/newsSnapshot';
import {
  NEWS_TOPIC_LABELS,
  NO_SALES_FILTERS,
  SALE_SCOPE_LABELS,
  defaultOrderFor,
  centralMidnight,
  formatEndsOn,
  formatNewsDate,
  hasSalesFilters,
  isEndingOrder,
  isNewToday,
  newsCursor,
  newsViewToSearch,
  parseNewsView,
  safeExternalUrl,
  type NewsOrder,
  type NewsView,
  type SalesFilters,
  type TopicFilter,
} from '../utils/news';
import type { NewsItem, SaleFilterRow } from '../types/news';
import { usePageH1 } from '../hooks/usePageHeadings';
import { PAGE_H1S } from '../constants/pageH1s';

const NEWS_PAGE_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'CollectionPage',
  '@id': 'https://boxed2built.com/news#page',
  url: 'https://boxed2built.com/news',
  name: 'Furniture Deals & Sales Near Spring Hill, TN',
  description: LOCAL_SEO_CONTENT.news.description,
  inLanguage: 'en-US',
  isPartOf: { '@type': 'WebSite', name: 'Boxed2Built', url: 'https://boxed2built.com' },
  about: ['Furniture sales', 'Furniture deals', 'Flat pack furniture', 'Furniture assembly'],
  spatialCoverage: { '@type': 'City', name: 'Spring Hill, TN' },
  breadcrumb: {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://boxed2built.com/' },
      { '@type': 'ListItem', position: 2, name: 'Deals & News', item: 'https://boxed2built.com/news' },
    ],
  },
};

/** Sales first: it is where the page opens and what most visitors come for. */
const TOPIC_FILTERS: Array<{ value: TopicFilter; label: string; description: string }> = [
  { value: 'deals', label: NEWS_TOPIC_LABELS.deals, description: 'Furniture sales at local stores and online' },
  { value: 'all', label: 'All news', description: 'Sales and furniture news together' },
  { value: 'flat_pack', label: NEWS_TOPIC_LABELS.flat_pack, description: 'Retailer updates, new products and recalls' },
  { value: 'furniture_assembly', label: NEWS_TOPIC_LABELS.furniture_assembly, description: 'Assembly tips and news' },
];

const ORDER_OPTIONS: Array<{ value: NewsOrder; label: string }> = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

/** Only sales have an end date, so these are offered on the Sales tab alone. */
const SALES_ORDER_OPTIONS: Array<{ value: NewsOrder; label: string }> = [
  { value: 'ending_soonest', label: 'Ending soonest' },
  { value: 'ending_latest', label: 'Ending latest' },
  ...ORDER_OPTIONS,
];

/** Identifies a view, so a slow response for one the visitor has left can be dropped. */
const viewKey = (view: NewsView) => `${view.topic}|${newsViewToSearch(view)}`;

const ALL_NEWS_VIEW: NewsView = { topic: 'all', order: 'newest', ...NO_SALES_FILTERS };

/** Cards shown at first, and how many each "Show more" press adds. */
const CARDS_PER_BATCH = 12;

/**
 * The page link is the source of truth for what is on screen, so a filtered
 * view can be shared, bookmarked and stepped through with the back button. It
 * is read through useSyncExternalStore: the pre-rendered page has no link, so
 * hydration uses the empty one and React then switches to the real one.
 */
const LOCATION_CHANGE_EVENT = 'news-view-change';
const subscribeToLocation = (notify: () => void) => {
  window.addEventListener('popstate', notify);
  window.addEventListener(LOCATION_CHANGE_EVENT, notify);
  return () => {
    window.removeEventListener('popstate', notify);
    window.removeEventListener(LOCATION_CHANGE_EVENT, notify);
  };
};
const getSearch = () => window.location.search;
const getServerSearch = () => '';
const subscribeNever = () => () => {};

/**
 * Changes when Central midnight passes, so a page left open overnight stops
 * marking yesterday's items as new without a reload.
 */
function useCentralDayTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const now = Date.now();
      // 30 hours after today's midnight always lands on tomorrow, even on a
      // daylight saving day, and tomorrow's midnight is the one to wait for.
      const next = new Date(centralMidnight(new Date(new Date(centralMidnight(new Date(now))).getTime() + 30 * 3600 * 1000))).getTime();
      // Timers cap near 24.8 days; a day is far below that.
      timer = setTimeout(() => {
        setTick((value) => value + 1);
        schedule();
      }, Math.max(1000, next - now + 1000));
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);
  return tick;
}

const NewsCard: React.FC<{ item: NewsItem }> = ({ item }) => {
  const date = formatNewsDate(item);
  const endsOn = formatEndsOn(item.ends_on);
  const sourceUrl = safeExternalUrl(item.source_url);
  const isNew = isNewToday(item);
  // On phones the summary is cut to 3 lines; a button opens the rest. The full
  // text always stays in the page.
  const summaryId = useId();
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);

  useEffect(() => {
    const el = summaryRef.current;
    if (!el || expanded) return;
    const measure = () => setClamped(el.scrollHeight > el.clientHeight + 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded, item.summary]);

  return (
    <article
      data-news-card
      className="relative overflow-hidden bg-white rounded-lg shadow-md border border-gray-100 p-6"
    >
      {isNew && (
        <span
          data-new-ribbon
          className="pointer-events-none absolute left-0 top-0 h-24 w-24 overflow-hidden"
        >
          <span
            aria-hidden="true"
            className="absolute left-[-34px] top-[18px] w-[130px] -rotate-45 bg-red-600 py-1 text-center text-xs font-bold uppercase tracking-wider text-white shadow"
          >
            New
          </span>
          <span className="sr-only">New today</span>
        </span>
      )}
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 mb-3 ${isNew ? 'pl-10' : ''}`}>
        <span
          className="inline-flex items-center rounded-full bg-brand-gold-light px-3 py-1 text-xs font-semibold text-brand-gold-dark"
        >
          {NEWS_TOPIC_LABELS[item.topic] ?? 'News'}
        </span>
        {item.store_name && (
          <span className="text-sm font-semibold text-gray-900">
            {item.store_name}
            {item.sale_scope && (
              <span className="ml-2 font-normal text-gray-500">{SALE_SCOPE_LABELS[item.sale_scope]}</span>
            )}
          </span>
        )}
        {date && (
          <time
            dateTime={item.source_published_on ?? item.published_at ?? undefined}
            className="text-sm text-gray-500"
          >
            {date}
          </time>
        )}
        {endsOn && (
          <span className="text-sm font-semibold text-brand-navy">Ends {endsOn}</span>
        )}
      </div>

      {/* Title and summary are plain text on purpose. They are written by an
          automated check, so they are never rendered as HTML. */}
      <h2 className="text-xl font-semibold text-gray-900 mb-2">{item.title}</h2>
      <div className="mb-4">
        <p
          ref={summaryRef}
          id={summaryId}
          className={`text-gray-600 leading-relaxed ${expanded ? '' : 'line-clamp-3 sm:line-clamp-none'}`}
        >
          {item.summary}
        </p>
        {(clamped || expanded) && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={summaryId}
            onClick={() => setExpanded((open) => !open)}
            className="sm:hidden inline-flex min-h-[44px] items-center gap-1 text-sm font-semibold text-brand-navy-deep"
          >
            {expanded ? 'Show less' : 'Show more'}
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={`transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>

      {sourceUrl ? (
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          onClick={() =>
            trackEvent('news_source_click', 'news_feed', {
              event_category: 'engagement',
              event_label: item.source_name,
              element_type: 'link',
              action_type: 'outbound_click',
              action_value: sourceUrl,
            })
          }
          className="inline-flex items-center gap-1.5 text-brand-navy hover:text-brand-navy-dark font-medium underline underline-offset-2"
        >
          Read at {item.source_name}
          <ExternalLink size={16} aria-hidden="true" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : (
        <p className="text-sm text-gray-500">Source: {item.source_name}</p>
      )}
    </article>
  );
};

const NewsPage: React.FC = () => {
  const h1 = usePageH1('/news', PAGE_H1S['/news']);
  const search = useSyncExternalStore(subscribeToLocation, getSearch, getServerSearch);
  // False while hydrating, so the first load waits for the real page link.
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const parsed = useMemo(() => parseNewsView(search), [search]);
  // Re-render at Central midnight so expired NEW ribbons clear.
  useCentralDayTick();
  // Where "new today" started when the first page loaded; later pages reuse it.
  const cutoffRef = useRef<string | undefined>(undefined);

  // The page opens on Sales. If that first load finds no sales, fall back to
  // All news once; after that the visitor's own choices (or a page link that
  // asked for something specific) are never overridden.
  const awaitingFirstLoad = useRef<boolean | null>(null);
  const [fellBackToAll, setFellBackToAll] = useState(false);

  const view = fellBackToAll ? ALL_NEWS_VIEW : parsed.view;
  const { topic, order, store, scope, type } = view;
  const filters: SalesFilters = { store, scope, type };
  const key = viewKey(view);

  const [saleOptions, setSaleOptions] = useState<SaleFilterRow[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<NewsItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // Each of these remembers which view it is about, so changing the view
  // clears them without anything having to reset them.
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [loadingMoreKey, setLoadingMoreKey] = useState<string | null>(null);
  // Set when the list on screen is the visitor's last good copy because a
  // fresh load failed.
  const [staleKey, setStaleKey] = useState<string | null>(null);
  const loading = loadedKey !== key;
  const error = failedKey === key;
  const loadingMore = loadingMoreKey === key;
  const showingSaved = staleKey === key;
  // How many of the loaded cards are on screen. Remembers its view, like the
  // keys above, so a new filter or sort starts again from the first batch.
  const [revealed, setRevealed] = useState<{ key: string; count: number } | null>(null);
  const shownCount = revealed?.key === key ? revealed.count : CARDS_PER_BATCH;
  const visibleItems = items.slice(0, shownCount);
  const hiddenCount = items.length - visibleItems.length;

  // The view the visitor is on right now, so a slow "load more" for one they
  // have already left cannot append to the wrong list.
  const currentView = useRef(key);
  useEffect(() => {
    currentView.current = key;
  }, [key]);

  // The back button leaves the fallback behind along with the view it replaced.
  useEffect(() => {
    const leaveFallback = () => setFellBackToAll(false);
    window.addEventListener('popstate', leaveFallback);
    return () => window.removeEventListener('popstate', leaveFallback);
  }, []);

  const showView = (next: NewsView) => {
    setFellBackToAll(false);
    window.history.pushState(null, '', `${window.location.pathname}${newsViewToSearch(next)}`);
    window.dispatchEvent(new Event(LOCATION_CHANGE_EVENT));
  };

  // The stores, local/online split and furniture types among the live sales.
  useEffect(() => {
    let cancelled = false;
    getSaleFilterOptions().then((rows) => {
      if (!cancelled) setSaleOptions(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // First page, on load and whenever the view changes or a retry is asked for.
  useEffect(() => {
    if (!hydrated) return undefined;
    if (awaitingFirstLoad.current === null) awaitingFirstLoad.current = !parsed.explicit;
    let cancelled = false;
    let fellBack = false;

    getPublishedNews({ topic: topic === 'all' ? null : topic, order, store, scope, type })
      .then((result) => {
        if (cancelled) return;
        cutoffRef.current = result.cutoff;
        if (awaitingFirstLoad.current) {
          awaitingFirstLoad.current = false;
          if (topic === 'deals' && result.items.length === 0) {
            // Stay in the loading state; the view changing reruns this effect.
            // No sales is a real answer, so a saved copy of them must go.
            saveSnapshot(key, [], null);
            fellBack = true;
            setFellBackToAll(true);
            return;
          }
        }
        setItems(result.items);
        setHasMore(result.hasMore);
        setTotal(result.total);
        saveSnapshot(key, result.items, result.total);
        // A failure recorded for this view earlier no longer applies.
        setFailedKey((failed) => (failed === key ? null : failed));
        setStaleKey((stale) => (stale === key ? null : stale));
      })
      .catch(() => {
        if (cancelled) return;
        // Better a list that may be slightly out of date than an error page.
        const saved = loadSnapshot(key);
        if (saved) {
          setItems(saved.items);
          setHasMore(false);
          setTotal(null);
          setStaleKey(key);
          return;
        }
        setItems([]);
        setHasMore(false);
        setTotal(null);
        setFailedKey(key);
      })
      .finally(() => {
        if (!cancelled && !fellBack) setLoadedKey(key);
      });

    return () => {
      cancelled = true;
    };
    // `key` and `parsed` follow the view's own fields, listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, topic, order, store, scope, type, reloadKey]);

  const handleTopicChange = (nextTopic: TopicFilter) => {
    if (nextTopic === topic) return;
    // Entering Sales starts on "Ending soonest"; leaving it drops an end-date
    // order, which means nothing on the other tabs. Store filters belong to Sales.
    const nextOrder =
      nextTopic === 'deals' ? defaultOrderFor('deals') : isEndingOrder(order) ? 'newest' : order;
    showView({ topic: nextTopic, order: nextOrder, ...NO_SALES_FILTERS });
    trackEvent('news_filter', 'news_feed', {
      event_category: 'engagement',
      event_label: nextTopic,
      element_type: 'button',
      action_type: 'filter',
    });
  };

  const handleOrderChange = (nextOrder: NewsOrder) => {
    if (nextOrder === order) return;
    showView({ ...view, order: nextOrder });
    trackEvent('news_sort', 'news_feed', {
      event_category: 'engagement',
      event_label: nextOrder,
      element_type: 'button',
      action_type: 'sort',
    });
  };

  const handleSaleFiltersChange = (next: SalesFilters) => {
    showView({ ...view, ...next });
    const changed = (['store', 'scope', 'type'] as const).find((field) => next[field] !== filters[field]);
    trackEvent('news_sale_filter', 'news_feed', {
      event_category: 'engagement',
      event_label: changed ? `${changed}:${next[changed] ?? 'all'}` : 'none',
      element_type: 'button',
      action_type: 'filter',
    });
  };

  const handleRetry = () => {
    setFailedKey(null);
    setStaleKey(null);
    setLoadedKey(null);
    setReloadKey((n) => n + 1);
  };

  const handleLoadMore = async () => {
    const requestedTopic = topic;
    const requestedView = key;
    // Paged by "older than the last story shown", so a story approved or
    // unpublished since the first page loaded cannot repeat or skip one.
    const cursor = newsCursor(items, order);
    if (!cursor) {
      // Nothing to anchor on, so there is no next page to ask for.
      setHasMore(false);
      return;
    }
    setLoadingMoreKey(requestedView);
    setFailedKey(null);
    // Asked for on purpose: every loaded card shows now, and the next page in full.
    setRevealed({ key: requestedView, count: Number.POSITIVE_INFINITY });
    try {
      const result = await getPublishedNews({
        topic: requestedTopic === 'all' ? null : requestedTopic,
        cursor,
        order,
        store,
        scope,
        type,
        cutoff: cutoffRef.current,
      });
      if (currentView.current !== requestedView) return;
      setItems((previous) => {
        const seen = new Set(previous.map((item) => item.id));
        return [...previous, ...result.items.filter((item) => !seen.has(item.id))];
      });
      setHasMore(result.hasMore);
    } catch {
      if (currentView.current === requestedView) setFailedKey(requestedView);
    } finally {
      setLoadingMoreKey((current) => (current === requestedView ? null : current));
    }
  };

  // Sits at the end of the Sales filter row, or on its own on the other tabs.
  const sortControl = (
    <label className="relative flex items-center gap-2 text-[15px]">
      <span className="whitespace-nowrap text-gray-700">Sort by</span>
      <select
        value={order}
        onChange={(event) => handleOrderChange(event.target.value as NewsOrder)}
        className="h-11 cursor-pointer appearance-none rounded-lg bg-transparent pl-1 pr-8 font-bold text-brand-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        {(topic === 'deals' ? SALES_ORDER_OPTIONS : ORDER_OPTIONS).map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-navy"
        aria-hidden="true"
      />
    </label>
  );

  return (
    <>
      <Head>
        <title>{LOCAL_SEO_CONTENT.news.title}</title>
        <meta name="description" content={LOCAL_SEO_CONTENT.news.description} />
        <link rel="canonical" href="https://boxed2built.com/news" />
        <meta property="og:url" content="https://boxed2built.com/news" />
        <meta name="keywords" content="furniture deals, furniture sales, furniture sales Spring Hill TN, furniture deals near me, flat pack furniture news, furniture assembly news, Franklin TN furniture sales" />
        <meta property="og:title" content={LOCAL_SEO_CONTENT.news.title} />
        <meta property="og:description" content={LOCAL_SEO_CONTENT.news.description} />
        <meta name="twitter:title" content={LOCAL_SEO_CONTENT.news.title} />
        <meta name="twitter:description" content={LOCAL_SEO_CONTENT.news.description} />
        <script type="application/ld+json">{JSON.stringify(NEWS_PAGE_SCHEMA)}</script>
      </Head>
      <Header />
      <main className="pt-10 xl:pt-20">
        {/* Page Header */}
        {/* Kept short so the sales start near the top of the screen. The top
            padding clears the fixed header, which is taller than main's padding. */}
        <section className="bg-linear-to-br from-blue-50 to-gray-100 pt-12 pb-6 sm:pb-8">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto text-center">
              <Breadcrumbs
                items={[
                  { label: 'Home', href: '/' },
                  { label: 'Deals & News', href: '/news', current: true },
                ]}
                className="mb-4"
              />

              <p className="inline-flex items-center gap-2 rounded-full bg-brand-gold-light px-3 py-1 text-sm font-semibold text-brand-gold-dark mb-3">
                <span className="h-2 w-2 rounded-full bg-brand-gold-cta" aria-hidden="true" />
                Updated daily
              </p>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-gray-900 mb-3">{h1}</h1>
              <p className="text-base sm:text-lg text-left sm:text-center text-gray-600 mb-4">
                The best place to find furniture deals and sales, checked and updated every
                day. See what is on sale now at stores in and around Spring Hill, TN, and
                online, before you buy.
              </p>
              <SalesSubscribeButton />
            </div>
          </div>
        </section>

        {/* Feed */}
        <section className="pt-4 pb-12 sm:pt-6 bg-white" aria-labelledby="news-feed-heading">
          <div className="container mx-auto px-4">
            <div className="max-w-3xl lg:max-w-6xl mx-auto">
              <h2 id="news-feed-heading" className="sr-only">
                Furniture deals, sales and news
              </h2>

              <div className="max-w-3xl mx-auto">
                <NewsTopicMenu options={TOPIC_FILTERS} value={topic} onChange={handleTopicChange} />

                {topic === 'deals' ? (
                  <SaleFilters
                    rows={saleOptions}
                    filters={filters}
                    resultCount={loading ? null : total}
                    onChange={handleSaleFiltersChange}
                    sort={sortControl}
                  />
                ) : (
                  <div className="mb-8 flex justify-end">{sortControl}</div>
                )}
              </div>

              <div aria-live="polite" aria-busy={loading}>
                {loading ? (
                  <div className="flex items-center justify-center py-20">
                    <div
                      className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"
                      role="status"
                      aria-label="Loading news"
                    ></div>
                  </div>
                ) : error && items.length === 0 ? (
                  <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
                    <p className="text-red-700 mb-4">
                      The news feed could not be loaded. Please try again.
                    </p>
                    <button
                      type="button"
                      onClick={handleRetry}
                      className="rounded-lg bg-white border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100 transition-colors"
                    >
                      Try again
                    </button>
                  </div>
                ) : items.length === 0 ? (
                  <div className="bg-gray-50 border border-gray-200 rounded-lg p-10 text-center">
                    <Newspaper className="w-10 h-10 text-gray-400 mx-auto mb-4" aria-hidden="true" />
                    <p className="text-gray-700 font-medium">
                      {topic === 'all'
                        ? 'No news posted yet. Check back soon.'
                        : topic === 'deals'
                          ? hasSalesFilters(filters)
                            ? 'No sales match those filters.'
                            : 'No furniture sales posted right now. Check back soon.'
                          : 'Nothing posted on this topic yet.'}
                    </p>
                    {topic === 'deals' && hasSalesFilters(filters) && (
                      <button
                        type="button"
                        onClick={() => handleSaleFiltersChange(NO_SALES_FILTERS)}
                        className="mt-3 mr-4 text-brand-navy hover:text-brand-navy-dark font-medium underline"
                      >
                        Clear filters
                      </button>
                    )}
                    {topic !== 'all' && (
                      <button
                        type="button"
                        onClick={() => handleTopicChange('all')}
                        className="mt-3 text-brand-navy hover:text-brand-navy-dark font-medium underline"
                      >
                        Show all news
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    {showingSaved && (
                      <div
                        role="status"
                        className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
                      >
                        <span>
                          We could not load the latest list, so this is the one you saw last. Some
                          sales may have changed or ended.
                        </span>
                        <button
                          type="button"
                          onClick={handleRetry}
                          className="font-medium text-amber-900 underline underline-offset-2 hover:text-amber-950"
                        >
                          Try again
                        </button>
                      </div>
                    )}
                    <div ref={listRef} className="grid gap-6 lg:grid-cols-2">
                      {visibleItems.map((item) => (
                        <NewsCard key={item.id} item={item} />
                      ))}
                    </div>

                    {(hiddenCount > CARDS_PER_BATCH || (hiddenCount > 0 && !hasMore)) && (
                      <div className="mt-8 text-center">
                        <button
                          type="button"
                          onClick={() => setRevealed({ key, count: shownCount + CARDS_PER_BATCH })}
                          className="rounded-lg border-2 border-brand-navy px-6 py-2.5 font-medium text-brand-navy hover:border-brand-navy-dark hover:text-brand-navy-dark hover:bg-gray-50 transition-colors"
                        >
                          {hiddenCount > CARDS_PER_BATCH
                            ? `Show ${CARDS_PER_BATCH} more`
                            : `Show all ${items.length}`}
                        </button>
                      </div>
                    )}

                    {error && (
                      <p className="mt-6 text-center text-sm text-red-700">
                        More news could not be loaded. Please try again.
                      </p>
                    )}

                    {/* The last few loaded cards come with the next page. */}
                    {hasMore && hiddenCount <= CARDS_PER_BATCH && (
                      <div className="mt-8 text-center">
                        <button
                          type="button"
                          onClick={handleLoadMore}
                          disabled={loadingMore}
                          className="rounded-lg border-2 border-brand-navy px-6 py-2.5 font-medium text-brand-navy hover:border-brand-navy-dark hover:text-brand-navy-dark hover:bg-gray-50 transition-colors disabled:border-gray-400 disabled:text-gray-500 disabled:cursor-not-allowed"
                        >
                          {loadingMore ? 'Loading...' : 'Load more'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="max-w-3xl mx-auto">
                <p className="mt-10 pt-6 border-t border-gray-200 text-gray-600">
                  You will also find the latest flat pack furniture and furniture assembly news,
                  from retailer updates and new product lines to recalls and safety notices. Each
                  item is a short summary with a link to the original source.
                </p>
                <p className="mt-4 text-sm text-gray-500">
                  Summaries are prepared with AI assistance and reviewed before posting. They are
                  brief by design, so follow the source link for the full story. Sales are set by
                  the stores, not by Boxed2Built, and can change or end without notice, so confirm
                  the details with the store before you buy.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Related Services */}
        <section className="py-8 bg-gray-50 border-t border-gray-200">
          <div className="container mx-auto px-4">
            <div className="max-w-4xl mx-auto">
              <p className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-4 text-center">
                Have furniture waiting in a box?
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl mx-auto">
                <a
                  href="/services/furniture-assembly"
                  className="group flex items-center justify-between bg-white hover:bg-blue-50 border border-gray-200 hover:border-blue-300 rounded-lg px-5 py-4 shadow-sm transition-colors"
                  onClick={() =>
                    trackEvent('link_click', 'news_page', {
                      event_category: 'navigation',
                      event_label: 'news_to_furniture_assembly',
                      action_value: '/services/furniture-assembly',
                    })
                  }
                >
                  <div>
                    <p className="text-gray-900 font-semibold text-sm">Furniture Assembly Service</p>
                    <p className="text-gray-500 text-xs mt-0.5">IKEA, Wayfair, Amazon &amp; all brands</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-brand-navy group-hover:translate-x-1 transition-transform shrink-0 ml-3" />
                </a>
                <a
                  href="/faq"
                  className="group flex items-center justify-between bg-white hover:bg-blue-50 border border-gray-200 hover:border-blue-300 rounded-lg px-5 py-4 shadow-sm transition-colors"
                  onClick={() =>
                    trackEvent('link_click', 'news_page', {
                      event_category: 'navigation',
                      event_label: 'news_to_faq',
                      action_value: '/faq',
                    })
                  }
                >
                  <div>
                    <p className="text-gray-900 font-semibold text-sm">Furniture Assembly FAQ</p>
                    <p className="text-gray-500 text-xs mt-0.5">Pricing, scheduling &amp; what to expect</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-brand-navy group-hover:translate-x-1 transition-transform shrink-0 ml-3" />
                </a>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 justify-center mt-6">
                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center px-8 py-4 bg-brand-gold-cta text-brand-navy-deep font-semibold rounded-lg hover:bg-brand-gold-cta-hover transition-colors shadow-md border-2 border-brand-gold-cta hover:border-brand-gold-cta-hover"
                >
                  Get a Free Quote
                  <ArrowRight className="ml-2 w-5 h-5" />
                </Link>
                <CallButton size="lg" pageSection="news_page_cta" />
              </div>
            </div>
          </div>
        </section>
      </main>
      <NewsScrollBar listRef={listRef} total={total} loaded={visibleItems.length} />
      <Footer />
    </>
  );
};

export default NewsPage;
