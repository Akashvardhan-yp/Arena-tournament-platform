'use client';

import '@/index.css';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import HomePage from '@/app/pages/HomePage';
import AdminPage from '@/app/pages/AdminPage';
import AdminGate from '@/firebase/AdminGate';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/admin" element={<AdminGate><AdminPage /></AdminGate>} />
      </Routes>
      <Toaster />
    </BrowserRouter>
  );
}

export default App;
