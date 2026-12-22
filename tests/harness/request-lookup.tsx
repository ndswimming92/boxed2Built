/**
 * Test harness for the public /lookup-request page: the shipped page against
 * stubbed responses. Not part of the app build.
 */
import '../../src/index.css';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { NotificationBarProvider } from '../../src/contexts/NotificationBarContext';
import RequestLookupPage from '../../src/pages/RequestLookupPage';

createRoot(document.getElementById('root')!).render(
  <HelmetProvider>
    <BrowserRouter>
      <NotificationBarProvider>
        <RequestLookupPage />
      </NotificationBarProvider>
    </BrowserRouter>
  </HelmetProvider>,
);
