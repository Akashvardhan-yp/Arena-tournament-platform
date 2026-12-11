// The original /admin page had no login of its own (UI Bakery protected it). On Firebase it is
// gated twice: here in the UI, and by firestore.rules (only admins can write web_* collections).
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { GoogleAuthProvider, onAuthStateChanged, sendEmailVerification, signInWithEmailAndPassword, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth } from './config';
import AppLogo from '@/app/components/AppLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';

const OWNER_ADMIN_EMAIL = 'akashvardhan2006@gmail.com';

export default function AdminGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => onAuthStateChanged(auth, async u => {
    setUser(u);
    if (!u) { setIsAdmin(false); return; }
    setIsAdmin(null);
    const t = await u.getIdTokenResult(true);
    const roles = ((t.claims.roles as string[]) || []).map(r => r.toLowerCase());
    const isVerifiedOwner = u.email?.toLowerCase() === OWNER_ADMIN_EMAIL && u.emailVerified;
    setIsAdmin(isVerifiedOwner || roles.includes('admin') || roles.includes('moderator'));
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
            {user.email?.toLowerCase() === OWNER_ADMIN_EMAIL && !user.emailVerified ? (
              <>
                <p className="text-center text-sm text-muted-foreground">Verify the administrator email address before opening the management panel.</p>
                <Button className="w-full" variant="outline" onClick={() => sendEmailVerification(user).then(() => toast.success('Verification email sent.')).catch(fail)}>
                  Resend verification email
                </Button>
              </>
            ) : (
              <p className="text-center text-sm text-muted-foreground">{user.email} doesn't have admin access.</p>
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
