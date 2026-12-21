/**
 * Test harness for Admin > Page Headings: the shipped page mounted against
 * stubbed Supabase responses. Not part of the app build.
 */
import '../../src/index.css';
import { createRoot } from 'react-dom/client';
import { PageHeadingsView } from '../../src/pages/admin/PageHeadingsPage';

createRoot(document.getElementById('root')!).render(
  <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
    <PageHeadingsView organizationId="org-1" />
  </div>,
);
