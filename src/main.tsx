import {lazy, Suspense} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// /driver — приложение водителя, /admin — панель диспетчера, остальное — пассажир.
const DriverApp = lazy(() => import('./driver/DriverApp.tsx'));
const DispatcherApp = lazy(() => import('./dispatcher/DispatcherApp.tsx'));
// BASE — '/' на своём сервере или '/kochkor-taxi/' на GitHub Pages.
const BASE = import.meta.env.BASE_URL;
const rawPath = window.location.pathname;
const path = (
  rawPath.startsWith(BASE) ? `/${rawPath.slice(BASE.length)}` : rawPath
).replace(/\/+$/, '');

// Tier 1: Global Maps JavaScript API auth & tile quota listener
(window as unknown as {gm_authFailure?: () => void}).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

// Водителю — отдельная иконка «В путь Водитель», которая открывает /driver.
if (path === '/driver') {
  document.getElementById('app-manifest')?.setAttribute('href', `${BASE}driver.webmanifest`);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#19191C');
}

function Root() {
  if (path === '/driver' || path === '/admin') {
    return (
      <Suspense fallback={null}>
        {path === '/driver' ? <DriverApp /> : <DispatcherApp />}
      </Suspense>
    );
  }
  return <App />;
}

createRoot(document.getElementById('root')!).render(<Root />);

// Установка на телефон (PWA): офлайн-кэш оболочки сайта.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${BASE}sw.js`, {scope: BASE}).catch(() => undefined);
  });
}
