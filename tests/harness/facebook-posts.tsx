/**
 * Test harness for Admin > Facebook Posts: the shipped page mounted against
 * stubbed Supabase responses. Not part of the app build.
 */
import '../../src/index.css';
import { createRoot } from 'react-dom/client';
import { FacebookPostsView } from '../../src/pages/admin/FacebookPostsPage';

createRoot(document.getElementById('root')!).render(
  <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
    <FacebookPostsView organizationId="org-1" />
  </div>,
);
