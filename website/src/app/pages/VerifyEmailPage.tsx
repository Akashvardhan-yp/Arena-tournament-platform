import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppLogo from '@/app/components/AppLogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useEffect, useRef, useState } from 'react';
import { arenaVerifyEmail } from '@/firebase/phpApi';

function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const started = useRef(false);
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(token ? 'Verifying your email address…' : 'This verification link is incomplete.');

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    arenaVerifyEmail(token).then(() => {
      setStatus('success');
      setMessage('Your email address is verified. Return to the Arena League app and sign in again to refresh your account permissions.');
    }).catch((error: any) => {
      setStatus('error');
      setMessage(error?.message || 'This verification link is invalid or has expired. Request a new link from the app.');
    });
  }, [token]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-50 p-4">
      <Card className="w-full max-w-md rounded-3xl">
        <CardHeader className="items-center space-y-4 text-center">
          <AppLogo size="lg" showWordmark />
          <div>
            <CardTitle className="text-xl">Email verification</CardTitle>
            <CardDescription className="mt-2">Confirming your Arena League account.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <p role={status === 'error' ? 'alert' : 'status'} className={status === 'success' ? 'rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800' : status === 'error' ? 'rounded-lg bg-amber-50 p-3 text-sm text-amber-800' : 'rounded-lg bg-neutral-100 p-3 text-sm text-neutral-700'}>{message}</p>
          <Button asChild className="w-full"><Link to="/">Return to Arena League</Link></Button>
        </CardContent>
      </Card>
    </main>
  );
}

export default VerifyEmailPage;
