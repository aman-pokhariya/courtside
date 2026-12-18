// The entry point. It wraps the app in the "providers" every page relies on:
// TanStack Query (data), React Router (pages) and the toast pop-ups.
import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Toaster } from 'react-hot-toast';
import { BrowserRouter } from 'react-router';
import App from './App.jsx';
import './index.css';
import { queryClient } from './lib/queryClient.js';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
      {/* Top centre, so toasts never cover the "Ask AI" button. The colours follow the day/night theme. */}
      <Toaster
        position="top-center"
        toastOptions={{
          style: {
            background: 'var(--color-ink-800)',
            color: 'var(--color-ink-100)',
            border: '1px solid color-mix(in srgb, var(--color-ink-100) 12%, transparent)',
            fontSize: '14px',
          },
          success: { iconTheme: { primary: 'var(--color-sea)', secondary: 'var(--color-ink-800)' } },
          error: { iconTheme: { primary: 'var(--color-coral)', secondary: 'var(--color-ink-800)' } },
        }}
      />
    </QueryClientProvider>
  </StrictMode>,
);
