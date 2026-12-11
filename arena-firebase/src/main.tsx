import React from 'react';
import ReactDOM from 'react-dom/client';
import App from '@/app/app';
import AuthGate from '@/firebase/AuthGate';
import { Toaster } from '@/components/ui/sonner';
import '@/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Toaster position="top-center" richColors />
    <AuthGate><App /></AuthGate>
  </React.StrictMode>,
);
