/**
 * Test harness that opens any one public page: `?page=BookingPage`. `&query=`
 * fills in the page's own address, such as `session_id=cs_1`, and `&notice=1`
 * puts the site-wide notice bar above it.
 *
 * The cart drawer is mounted alongside, as it is in the app.
 *
 * Not part of the app build — reachable only from the dev server.
 */
import '../../src/index.css';
import type { ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import NotificationBar from '../../src/components/NotificationBar';
import CartDrawer from '../../src/components/store/CartDrawer';
import { AuthProvider } from '../../src/contexts/AuthContext';
import { CartProvider, useCart } from '../../src/contexts/CartContext';
import { NotificationBarProvider } from '../../src/contexts/NotificationBarContext';
import { ToastProvider } from '../../src/contexts/ToastContext';
import type { NotificationBar as Notice } from '../../src/lib/supabase';

const PAGES = import.meta.glob<{ default: ComponentType }>('../../src/pages/*.tsx');

const params = new URLSearchParams(window.location.search);
const page = params.get('page') ?? '';
const query = params.get('query');
const load = PAGES[`../../src/pages/${page}.tsx`];

if (!load) throw new Error(`No page called ${page}`);

const notice = {
  id: params.get('notice') ?? '',
  message: 'Closed for the holiday',
  is_enabled: true,
  background_color: '#0E2748',
  text_color: '#FFFFFF',
  scroll_speed: 'medium',
} as Notice;

function OpenCart() {
  const { openCart } = useCart();
  return (
    <button type="button" onClick={openCart}>
      Open the cart
    </button>
  );
}

void load().then(({ default: Page }) => {
  createRoot(document.getElementById('root')!).render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[query ? `/page?${query}` : '/page']}>
        <AuthProvider>
          <ToastProvider>
            <CartProvider>
              <NotificationBarProvider>
                {params.has('notice') && <NotificationBar notification={notice} />}
                <Page />
                <OpenCart />
                <CartDrawer />
              </NotificationBarProvider>
            </CartProvider>
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    </HelmetProvider>,
  );
});
