import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AppLogo from '@/app/components/AppLogo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { arenaResetPassword } from '@/firebase/phpApi';

function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!token) { setError('This password-reset link is missing its security token. Request a new link from the Arena League app.'); return; }
    if (password.length < 10) { setError('Use at least 10 characters for your new password.'); return; }
    if (password !== confirmation) { setError('The two passwords do not match.'); return; }
    setBusy(true);
    try {
      await arenaResetPassword(token, password);
      setMessage('Your password has been changed. You can now sign in to Arena League with the new password.');
      setPassword('');
      setConfirmation('');
    } catch (e: any) {
      setError(e?.message || 'This link is invalid or has expired. Request a new password-reset link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-50 p-4">
      <Card className="w-full max-w-md rounded-3xl">
        <CardHeader className="items-center space-y-4 text-center">
          <AppLogo size="lg" showWordmark />
          <div>
            <CardTitle className="text-xl">Reset your password</CardTitle>
            <CardDescription className="mt-2">Choose a new password for your Arena League account.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {message ? (
            <div className="space-y-4 text-center">
              <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>
              <Button asChild className="w-full"><Link to="/">Return to Arena League</Link></Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              {!token ? <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">This link is incomplete. Request another reset link inside the app.</p> : null}
              <label className="block space-y-2 text-sm font-medium">
                New password
                <Input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} minLength={10} maxLength={200} required disabled={busy || !token} />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                Confirm new password
                <Input type="password" autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} minLength={10} maxLength={200} required disabled={busy || !token} />
              </label>
              {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
              <Button type="submit" className="w-full" disabled={busy || !token || password.length < 10 || password !== confirmation}>
                {busy ? 'Updating password…' : 'Update password'}
              </Button>
            </form>
          )}
          <p className="mt-5 text-center text-xs text-muted-foreground">For your security, reset links expire after one hour.</p>
        </CardContent>
      </Card>
    </main>
  );
}

export default ResetPasswordPage;
