import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  GoogleAuthProvider, EmailAuthProvider, browserSessionPersistence, onAuthStateChanged,
  reauthenticateWithCredential, reauthenticateWithPopup, sendEmailVerification,
  setPersistence, signInWithEmailAndPassword, signInWithPopup, signOut, type User,
} from 'firebase/auth';
import { auth } from './config';
import AppLogo from '@/app/components/AppLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';

const OWNER_ADMIN_EMAIL = 'akashvardhan2006@gmail.com';

export default function AdminGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reauthenticated, setReauthenticated] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let cancelled = false;
    setPersistence(auth, browserSessionPersistence).then(() => {
      if (cancelled) return;
      unsubscribe = onAuthStateChanged(auth, async currentUser => {
        setUser(currentUser);
        setReauthenticated(false);
        setPassword('');
        if (!currentUser) {
          setIsAdmin(false);
          setAuthReady(true);
          return;
        }
        setAuthReady(false);
        try {
          const token = await currentUser.getIdTokenResult(true);
          const roles = ((token.claims.roles as string[]) || []).map(role => role.toLowerCase());
          const verifiedOwner = currentUser.email?.trim().toLowerCase() === OWNER_ADMIN_EMAIL && currentUser.emailVerified;
          setIsAdmin(verifiedOwner || (currentUser.emailVerified && (roles.includes('admin') || roles.includes('moderator'))));
        } catch {
          setIsAdmin(false);
        } finally {
          setAuthReady(true);
        }
      });
    }).catch(error => {
      toast.error(error?.message || 'Could not start a secure admin session.');
      setAuthReady(true);
    });
    return () => { cancelled = true; unsubscribe?.(); };
  }, []);

  const fail = (error: any) => toast.error(String(error?.message || 'Sign-in failed').replace('Firebase: ', ''));
  const signIn = async (provider: 'email' | 'google') => {
    setBusy(true);
    try {
      if (provider === 'google') await signInWithPopup(auth, new GoogleAuthProvider());
      else await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    } catch (error) { fail(error); }
    finally { setBusy(false); }
  };

  const confirmAdminSession = async (provider?: 'email' | 'google') => {
    if (!user) return;
    setBusy(true);
    try {
      const providers = user.providerData.map(item => item.providerId);
      const selectedProvider = provider || (providers.includes('password') ? 'email' : 'google');
      if (selectedProvider === 'email' && providers.includes('password')) {
        if (!user.email || !password) throw new Error('Enter your password again to confirm admin access.');
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
      } else if (selectedProvider === 'google' && providers.includes('google.com')) {
        await reauthenticateWithPopup(user, new GoogleAuthProvider());
      } else {
        throw new Error('This sign-in method cannot re-verify the admin session. Sign in again with email/password or Google.');
      }
      setPassword('');
      setReauthenticated(true);
      toast.success('Admin session verified. This session ends when the browser is closed.');
    } catch (error) { fail(error); }
    finally { setBusy(false); }
  };

  if (!authReady) return <p className="p-8 text-sm text-muted-foreground">Checking secure admin access…</p>;
  if (user && isAdmin && reauthenticated) return <>{children}</>;

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 p-4">
      <Card className="w-full max-w-sm"><CardContent className="space-y-4 p-6">
        <div className="flex justify-center"><AppLogo size="md" /></div>
        <h1 className="text-center text-lg font-semibold">Arena League Admin</h1>
        {user && isAdmin ? (
          <>
            <p className="text-center text-sm text-muted-foreground">Confirm your identity again before opening admin controls.</p>
            {user.providerData.some(item => item.providerId === 'password') && (
              <Input type="password" autoComplete="current-password" placeholder="Re-enter admin password" value={password} onChange={event => setPassword(event.target.value)} />
            )}
            {user.providerData.some(item => item.providerId === 'google.com') && (
              <Button className="w-full" variant="outline" disabled={busy} onClick={() => confirmAdminSession('google')}>Verify with Google</Button>
            )}
            {user.providerData.some(item => item.providerId === 'password') && (
              <Button className="w-full" disabled={busy || !password} onClick={() => confirmAdminSession('email')}>Confirm admin access</Button>
            )}
            <Button className="w-full" variant="ghost" onClick={() => signOut(auth)}>Sign out</Button>
          </>
        ) : user ? (
          <>
            {user.email?.trim().toLowerCase() === OWNER_ADMIN_EMAIL && !user.emailVerified ? (
              <>
                <p className="text-center text-sm text-muted-foreground">Verify the owner email address before opening the management panel.</p>
                <Button className="w-full" variant="outline" onClick={() => sendEmailVerification(user).then(() => toast.success('Verification email sent.')).catch(fail)}>Resend verification email</Button>
              </>
            ) : (
              <p className="text-center text-sm text-muted-foreground">This signed-in account does not have administrator access.</p>
            )}
            <Button className="w-full" variant="outline" onClick={() => signOut(auth)}>Sign out</Button>
          </>
        ) : (
          <>
            <p className="text-center text-sm text-muted-foreground">Sign in with the authorized administrator account.</p>
            <Button className="w-full" variant="outline" disabled={busy} onClick={() => signIn('google')}>Continue with Google</Button>
            <Input type="email" autoComplete="username" placeholder="Admin email" value={email} onChange={event => setEmail(event.target.value)} />
            <Input type="password" autoComplete="current-password" placeholder="Admin password" value={password} onChange={event => setPassword(event.target.value)} />
            <Button className="w-full" disabled={busy || !email || !password} onClick={() => signIn('email')}>Sign in</Button>
          </>
        )}
        <Button asChild variant="ghost" className="w-full"><Link to="/">Back to site</Link></Button>
      </CardContent></Card>
    </div>
  );
}
