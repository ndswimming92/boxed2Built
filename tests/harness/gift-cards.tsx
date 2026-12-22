/**
 * Test harness for the public /gift-cards page.
 *
 * The page is mounted as shipped, against stubbed responses, so the specs cover
 * the real live preview, the real validation and the real checkout request.
 *
 * Not part of the app build — reachable only from the dev server.
 */
import '../../src/index.css';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { NotificationBarProvider } from '../../src/contexts/NotificationBarContext';
import { ToastProvider } from '../../src/contexts/ToastContext';
import GiftCardsPage from '../../src/pages/GiftCardsPage';

createRoot(document.getElementById('root')!).render(
  <HelmetProvider>
    <BrowserRouter>
      <NotificationBarProvider>
        <ToastProvider>
          <GiftCardsPage />
        </ToastProvider>
      </NotificationBarProvider>
    </BrowserRouter>
  </HelmetProvider>,
);
