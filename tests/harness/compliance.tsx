/**
 * Test harness for Admin > Compliance: the shipped page mounted against stubbed
 * Supabase responses, with the organization id the page would otherwise take
 * from the signed-in owner. Not part of the app build.
 */
import '../../src/index.css';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ComplianceView } from '../../src/pages/admin/CompliancePage';

createRoot(document.getElementById('root')!).render(
  <MemoryRouter>
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <ComplianceView organizationId="org-1" />
    </div>
  </MemoryRouter>,
);
