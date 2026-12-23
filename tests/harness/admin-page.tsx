/**
 * Test harness that opens any one admin page: `?page=ServicesPage`, or a
 * customer portal page: `?page=portal/SupportPage`. `&id=` fills in the id of a
 * detail page, and `&query=` the page's own address, such as
 * `connected=facebook`. `&guarded=1` puts the admin sign-in guard in front, as
 * the app does.
 *
 * These pages sit behind an auth guard, so a smoke test cannot reach the
 * real ones. What the specs check is that a page asks for its data when it
 * opens and shows what came back, which only needs the shipped page mounted
 * against stubbed network responses.
 *
 * Not part of the app build — reachable only from the dev server.
 */
import '../../src/index.css';
import type { ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ProtectedRoute from '../../src/components/admin/ProtectedRoute';
import { AuthProvider } from '../../src/contexts/AuthContext';
import { PrivacyModeProvider } from '../../src/contexts/PrivacyModeContext';
import { ToastProvider } from '../../src/contexts/ToastContext';

const PAGES = import.meta.glob<{ default: ComponentType }>([
  '../../src/pages/admin/*.tsx',
  '../../src/pages/portal/*.tsx',
]);

const params = new URLSearchParams(window.location.search);
const page = params.get('page') ?? '';
const load = PAGES[`../../src/pages/${page.includes('/') ? page : `admin/${page}`}.tsx`];
const id = params.get('id');
const query = params.get('query');
const guarded = params.has('guarded');
const start = `${id ? `/page/${id}` : '/page'}${query ? `?${query}` : ''}`;

if (!load) throw new Error(`No page called ${page}`);

void load().then(({ default: Page }) => {
  createRoot(document.getElementById('root')!).render(
    <MemoryRouter initialEntries={[start]}>
      <AuthProvider>
        <PrivacyModeProvider>
          <ToastProvider>
            <div className="min-h-screen bg-slate-50 p-6">
              <Routes>
                <Route path="/page/:id?" element={guarded ? <ProtectedRoute><Page /></ProtectedRoute> : <Page />} />
                <Route path="*" element={<p>Left the page</p>} />
              </Routes>
            </div>
          </ToastProvider>
        </PrivacyModeProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
});
