import React from 'react';
import ReactDOM from 'react-dom/client';
import App from '@/app/app';
import AuthGate from '@/firebase/AuthGate';
import ErrorBoundary from '@/app/components/ErrorBoundary';
import { Toaster } from '@/components/ui/sonner';
import '@/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Toaster position="top-center" richColors />
      <AuthGate><App /></AuthGate>
    </ErrorBoundary>
  </React.StrictMode>,
);
