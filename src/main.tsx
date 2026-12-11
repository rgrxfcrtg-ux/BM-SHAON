import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Cleanly unregister any previously cached PWA service workers so browsers always load the live website
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      for (const reg of registrations) {
        void reg.unregister();
      }
    })
    .catch(() => {
      // Ignore if service worker API is unavailable in sandboxed iframe
    });
}

createRoot(document.getElementById('root')!).render(<App />);
