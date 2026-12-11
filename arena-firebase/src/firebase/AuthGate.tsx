// The original app relied on UI Bakery's hosted login. This is the one new screen the APK needs;
// it reuses the app's own logo, Card/Input/Button components and brand gradient.
import { useState, type ReactNode } from 'react';
import { GoogleAuthProvider, signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, signInWithCredential, sendPasswordResetEmail } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { auth } from './config';
import { useAuthReady, useUser } from './shim';
import AppLogo from '@/app/components/AppLogo';
import EntryScreenArt from '@/app/components/EntryScreenArt';
import LoadingScreen from '@/app/components/LoadingScreen';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export default function AuthGate({ children }: { children: ReactNode }) {
  const ready = useAuthReady();
  const user = useUser();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);

  if (!ready) return <LoadingScreen />;
  if (user) return <>{children}</>;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try { await fn(); } catch (e: any) { toast.error(String(e?.message || 'Sign-in failed').replace('Firebase: ', '')); }
    finally { setBusy(false); }
  };
  const google = () => run(async () => {
    if (Capacitor.isNativePlatform()) {
      const { GoogleAuth } = await import('@codetrix-studio/capacitor-google-auth');
      const r = await GoogleAuth.signIn();
      await signInWithCredential(auth, GoogleAuthProvider.credential(r.authentication.idToken));
    } else await signInWithPopup(auth, new GoogleAuthProvider());
  });

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background p-4">
      <EntryScreenArt />
      <Card className="relative z-10 w-full max-w-sm rounded-3xl">
        <CardContent className="space-y-4 p-6">
          <div className="flex justify-center"><AppLogo size="lg" showWordmark /></div>
          <Button className="w-full" variant="outline" disabled={busy} onClick={google}>Continue with Google</Button>
          <div className="space-y-2">
            <Input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
            <Input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} />
            <Button className="w-full" disabled={busy || !email || password.length < 6}
              onClick={() => run(() => (mode === 'in' ? signInWithEmailAndPassword : createUserWithEmailAndPassword)(auth, email.trim(), password))}>
              {mode === 'in' ? 'Sign in' : 'Create account'}
            </Button>
            {mode === 'in' && <button type="button" className="w-full text-center text-xs text-muted-foreground underline" disabled={busy || !email.trim()} onClick={() => run(() => sendPasswordResetEmail(auth, email.trim()))}>Forgot password? Send reset email</button>}
            <button type="button" className="w-full text-center text-xs text-muted-foreground underline" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
              {mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
