/**
 * Test harness that opens any one admin page: `?page=ServicesPage`.
 *
 * The admin pages sit behind an auth guard, so a smoke test cannot reach the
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
import { AuthProvider } from '../../src/contexts/AuthContext';
import { PrivacyModeProvider } from '../../src/contexts/PrivacyModeContext';

const PAGES = import.meta.glob<{ default: ComponentType }>('../../src/pages/admin/*.tsx');

const params = new URLSearchParams(window.location.search);
const load = PAGES[`../../src/pages/admin/${params.get('page')}.tsx`];
const id = params.get('id');

if (!load) throw new Error(`No admin page called ${params.get('page')}`);

void load().then(({ default: Page }) => {
  createRoot(document.getElementById('root')!).render(
    <MemoryRouter initialEntries={[id ? `/page/${id}` : '/page']}>
      <AuthProvider>
        <PrivacyModeProvider>
          <div className="min-h-screen bg-slate-50 p-6">
            <Routes>
              <Route path="/page/:id?" element={<Page />} />
              <Route path="*" element={<p>Left the page</p>} />
            </Routes>
          </div>
        </PrivacyModeProvider>
      </AuthProvider>
    </MemoryRouter>,
  );
});
