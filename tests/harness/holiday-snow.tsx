/**
 * Test harness for the Christmas snow: `?path=/about` picks the page address.
 *
 * Mounts the shipped theme over a tall page with a link, a button and a stand-in
 * for the homepage quote form, so the specs can check what the snow stays out
 * of the way of without loading a whole marketing page.
 *
 * Not part of the app build — reachable only from the dev server.
 */
import '../../src/index.css';
import { createRoot } from 'react-dom/client';
import { Link, MemoryRouter } from 'react-router-dom';
import HolidayTheme from '../../src/components/holiday/HolidayTheme';

const path = new URLSearchParams(window.location.search).get('path') ?? '/';

createRoot(document.getElementById('root')!).render(
  <MemoryRouter initialEntries={[path]}>
    <HolidayTheme />
    <main>
      <div className="h-[1500px] bg-blue-50 p-8">
        <h1>Page</h1>
        <Link to="/services" className="block h-64 bg-white">Services</Link>
        <Link to="/contact">Contact</Link>
      </div>
      <section id="contact-form-section" className="h-[900px] bg-white p-8">
        <label>Name <input type="text" /></label>
      </section>
      <div className="h-[1500px] bg-gray-100 p-8">
        <label>Email <input type="email" /></label>
      </div>
      <footer className="bg-slate-900 p-4"><a href="#privacy" className="text-white">Privacy Policy</a></footer>
    </main>
  </MemoryRouter>,
);
