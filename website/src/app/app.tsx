'use client';

import '@/index.css';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import HomePage from '@/app/pages/HomePage';
const AdminPage = lazy(() => import('@/app/pages/AdminPage'));
import AdminGate from '@/firebase/AdminGate';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/admin" element={<AdminGate><Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-neutral-50 p-6 text-sm text-muted-foreground">Loading management panel…</main>}><AdminPage /></Suspense></AdminGate>} />
      </Routes>
      <Toaster />
    </BrowserRouter>
  );
}

export default App;
