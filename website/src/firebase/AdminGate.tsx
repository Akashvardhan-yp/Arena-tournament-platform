import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import AppLogo from '@/app/components/AppLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { apiRequest, arenaLogin, arenaLogout, arenaMe, clearArenaToken, hasArenaToken, type ArenaUser } from './phpApi';

export default function AdminGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ArenaUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!hasArenaToken()) { if (active) setAuthReady(true); return; }
      try {
        const result = await arenaMe();
        if (active) setUser(result.user);
      } catch {
        clearArenaToken();
      } finally {
        if (active) setAuthReady(true);
      }
    })();
    return () => { active = false; };
  }, []);

  const signIn = async () => {
    setBusy(true);
    try {
      const session = await arenaLogin(email, password);
      setUser(session.user);
      setPassword('');
      if (session.user.role !== 'admin') toast.error('This account does not have administrator access.');
      else if (!session.user.email_verified) toast.error('Verify the administrator email before using management tools.');
      else toast.success('Admin session started.');
    } catch (error: any) {
      toast.error(error?.message || 'Sign-in failed.');
    } finally { setBusy(false); }
  };

  const signOut = async () => {
    setBusy(true);
    try { await arenaLogout(); } catch { clearArenaToken(); }
    setUser(null); setPassword(''); setVerificationSent(false); setBusy(false);
  };

  const resendVerification = async () => {
    setBusy(true);
    try {
      await apiRequest('auth/resend-verification', { method: 'POST' });
      setVerificationSent(true);
      toast.success('If SMTP is configured, a verification email has been sent.');
    } catch (error: any) { toast.error(error?.message || 'Could not resend verification email.'); }
    finally { setBusy(false); }
  };

  if (!authReady) return <p className="p-8 text-sm text-muted-foreground">Checking secure admin access…</p>;
  if (user?.role === 'admin' && user.email_verified) return <>{children}</>;

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 p-4">
      <Card className="w-full max-w-sm"><CardContent className="space-y-4 p-6">
        <div className="flex justify-center"><AppLogo size="md" /></div>
        <h1 className="text-center text-lg font-semibold">Arena League Admin</h1>
        {user ? (
          <>
            {user.role === 'admin' && !user.email_verified ? (
              <>
                <p className="text-center text-sm text-muted-foreground">Verify the administrator email address before opening management tools.</p>
                <Button className="w-full" variant="outline" disabled={busy || verificationSent} onClick={resendVerification}>Resend verification email</Button>
              </>
            ) : (
              <p className="text-center text-sm text-muted-foreground">This signed-in account does not have administrator access.</p>
            )}
            <Button className="w-full" variant="outline" disabled={busy} onClick={signOut}>Sign out</Button>
          </>
        ) : (
          <>
            <p className="text-center text-sm text-muted-foreground">Sign in with the authorized Arena League administrator account.</p>
            <Input type="email" autoComplete="username" placeholder="Admin email" value={email} onChange={event => setEmail(event.target.value)} />
            <Input type="password" autoComplete="current-password" placeholder="Admin password" value={password} onChange={event => setPassword(event.target.value)} />
            <Button className="w-full" disabled={busy || !email || !password} onClick={signIn}>{busy ? 'Signing in…' : 'Sign in'}</Button>
          </>
        )}
        <Button asChild variant="ghost" className="w-full"><Link to="/">Back to site</Link></Button>
      </CardContent></Card>
    </div>
  );
}
