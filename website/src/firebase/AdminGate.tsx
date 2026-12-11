// The original /admin page had no login of its own (UI Bakery protected it). On Firebase it is
// gated twice: here in the UI, and by firestore.rules (only admins can write web_* collections).
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, sendEmailVerification, type User } from 'firebase/auth';
import { auth, call } from './config';
import AppLogo from '@/app/components/AppLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';

export default function AdminGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => onAuthStateChanged(auth, async u => {
    setUser(u); setIsAdmin(null);
    if (!u) return;
    try { await call('syncRoles'); } catch { /* functions not reachable: fall back to existing claims */ }
    const t = await u.getIdTokenResult(true);
    const roles = ((t.claims.roles as string[]) || []).map(r => r.toLowerCase());
    setIsAdmin(roles.includes('admin') || roles.includes('moderator') ||
      (u.emailVerified && (u.email || '').toLowerCase() === 'akashvardhan2006@gmail.com'));
  }), []);

  const fail = (e: any) => toast.error(String(e?.message || 'Sign-in failed').replace('Firebase: ', ''));

  if (user === undefined || (user && isAdmin === null)) return <p className="p-8 text-sm text-muted-foreground">Checking access…</p>;
  if (user && isAdmin) return <>{children}</>;

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 p-4">
      <Card className="w-full max-w-sm"><CardContent className="space-y-4 p-6">
        <div className="flex justify-center"><AppLogo size="md" /></div>
        {user ? (
          <>
            <p className="text-center text-sm text-muted-foreground">
              {user.email?.toLowerCase() === 'akashvardhan2006@gmail.com' && !user.emailVerified
                ? 'Verify this email address to enable administrator access.'
                : `${user.email} doesn't have admin access.`}
            </p>
            {user.email?.toLowerCase() === 'akashvardhan2006@gmail.com' && !user.emailVerified && (
              <Button className="w-full" onClick={() => sendEmailVerification(user)
                .then(() => toast.success('Verification email sent. Open it, verify your email, then sign in again.'))
                .catch(fail)}>Send verification email</Button>
            )}
            <Button className="w-full" variant="outline" onClick={() => signOut(auth)}>Sign out</Button>
          </>
        ) : (
          <>
            <Button className="w-full" variant="outline" onClick={() => signInWithPopup(auth, new GoogleAuthProvider()).catch(fail)}>Continue with Google</Button>
            <Input type="email" placeholder="Admin email" value={email} onChange={e => setEmail(e.target.value)} />
            <Input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} />
            <Button className="w-full" disabled={!email || !password} onClick={() => signInWithEmailAndPassword(auth, email.trim(), password).catch(fail)}>Sign in</Button>
          </>
        )}
        <Button asChild variant="ghost" className="w-full"><Link to="/">Back to site</Link></Button>
      </CardContent></Card>
    </div>
  );
}
