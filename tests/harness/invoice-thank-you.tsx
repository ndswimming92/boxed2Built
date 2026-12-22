/**
 * Test harness for the page a customer lands on after paying an invoice: the
 * shipped page against stubbed responses. Not part of the app build.
 */
import '../../src/index.css';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import InvoiceThankYouPage from '../../src/pages/InvoiceThankYouPage';

createRoot(document.getElementById('root')!).render(
  <MemoryRouter initialEntries={['/pay/inv-1/token-1/thank-you']}>
    <Routes>
      <Route path="/pay/:invoiceId/:paymentToken/thank-you" element={<InvoiceThankYouPage />} />
    </Routes>
  </MemoryRouter>,
);
