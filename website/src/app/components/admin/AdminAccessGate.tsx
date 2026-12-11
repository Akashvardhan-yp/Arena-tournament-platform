import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut, type User } from 'firebase/auth';
import { auth } from '@/firebase/config';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const ADMIN_EMAIL = 'akashvardhan2006@gmail.com';

export default function AdminAccessGate({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [email, setEmail] = useState(ADMIN_EMAIL);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  const isAdmin = user?.email?.toLowerCase() === ADMIN_EMAIL;

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const enteredEmail = email.trim().toLowerCase();
      if (enteredEmail !== ADMIN_EMAIL) {
        setError('This email is not approved for website administration.');
        return;
      }
      await signInWithEmailAndPassword(auth, enteredEmail, password);
      setPassword('');
    } catch (err: any) {
      setError(err?.message || 'Sign in failed. Check your email and password.');
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (email.trim().toLowerCase() !== ADMIN_EMAIL) {
      setError('Enter the approved administrator email address.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await sendPasswordResetEmail(auth, ADMIN_EMAIL);
      setError('Password reset email sent. Check your inbox.');
    } catch (err: any) {
      setError(err?.message || 'Could not send reset email.');
    } finally {
      setBusy(false);
    }
  }

  if (isAdmin) return <>{children}</>;

  return (
    <main className="grid min-h-screen place-items-center bg-neutral-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Website administrator sign in</CardTitle>
          <p className="text-sm text-muted-foreground">Sign in with the approved administrator email address.</p>
        </CardHeader>
        <CardContent>
          {user ? (
            <div className="space-y-3">
              <p className="text-sm text-red-600">This account does not have website administrator access.</p>
              <Button className="w-full" variant="outline" onClick={() => signOut(auth)}>Sign out and use admin account</Button>
            </div>
          ) : (
            <form onSubmit={login} className="space-y-3">
              <Input type="email" autoComplete="username" placeholder="Admin email" value={email} onChange={e => setEmail(e.target.value)} required />
              <Input type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
              {error && <p className="text-sm text-red-600">{error}</p>}
              <Button className="w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
              <button type="button" className="w-full text-sm text-muted-foreground underline" disabled={busy} onClick={resetPassword}>Forgot password?</button>
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
