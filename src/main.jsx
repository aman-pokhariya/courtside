import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

// An update replaces the code files on the server. If someone still has the
// game open, the files for their next screen are gone and it would stay blank.
// So load the new version instead, at most once a minute to never loop.
window.addEventListener('vite:preloadError', () => {
  if (!navigator.onLine) return; // no internet: a reload would lose the page
  try {
    if (Date.now() - Number(sessionStorage.getItem('courtside:reloaded')) < 60000) return;
    sessionStorage.setItem('courtside:reloaded', String(Date.now()));
  } catch { return; } // no storage: can't tell a loop, so leave it
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
