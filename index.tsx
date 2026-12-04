
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { Toaster } from 'sonner';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

// Suppress benign Vite HMR websocket errors, Firestore stream teardown aborts, and third-party browser extension rejections
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason;
  const name = typeof reason === 'object' && reason?.name ? String(reason.name) : '';
  const msg = typeof reason === 'string' ? reason : reason?.message || '';
  const stack = typeof reason === 'object' && reason?.stack ? String(reason.stack) : '';
  if (
    msg.includes('WebSocket') ||
    reason === 'WebSocket closed without opened.' ||
    stack.includes('chrome-extension://') ||
    stack.includes('moz-extension://') ||
    (name === 'AbortError' &&
      (msg.includes('signal is aborted') ||
        stack.includes('firebase_firestore') ||
        stack.includes('@firebase')))
  ) {
    event.preventDefault();
  }
});

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <Toaster position="top-right" richColors offset={{ top: 88, right: 16 }} style={{ zIndex: 210 }} />
    <App />
  </React.StrictMode>
);
