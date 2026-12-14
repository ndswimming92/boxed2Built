/**
 * Test harness for Admin > Site Design Review: the shipped page mounted against
 * stubbed Supabase responses, with the organization id the page would otherwise
 * take from the signed-in admin. Not part of the app build.
 */
import '../../src/index.css';
import { createRoot } from 'react-dom/client';
import { SiteReviewView } from '../../src/pages/admin/SiteReviewPage';

createRoot(document.getElementById('root')!).render(
  <div className="min-h-screen bg-slate-50 p-6">
    <SiteReviewView
      organizationId={new URLSearchParams(window.location.search).get('org') === 'none' ? null : 'org-1'}
    />
  </div>,
);
