// The original app relied on UI Bakery's hosted login. This is the one new screen the APK needs;
// it reuses the app's own logo, Card/Input/Button components and brand gradient.
import { useEffect, useState, type ReactNode } from 'react';
import { useLoadAction } from '@arena/firebase-data';
import loadMyProfile from '@/actions/loadMyProfile';
import { GoogleAuthProvider, signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, signInWithCredential, sendEmailVerification, sendPasswordResetEmail } from 'firebase/auth';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';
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
  const [profiles, profileLoading] = useLoadAction(loadMyProfile, [], { userEmail: user?.email ?? '' }, { enabled: !!user });
  const playerProfile = profiles?.[0] ?? null;
  const [profileCheckedUid, setProfileCheckedUid] = useState<string | null>(null);
  useEffect(() => {
    if (!user) setProfileCheckedUid(null);
    else if (!profileLoading) setProfileCheckedUid(user.uid);
  }, [user?.uid, profileLoading]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, purpose: 'signin' | 'other' = 'other'): Promise<boolean> => {
    setBusy(true);
    try {
      await fn();
      return true;
    } catch (e: any) {
      const code = String(e?.code || '');
      const invalidCredentials = [
        'auth/invalid-credential',
        'auth/invalid-login-credentials',
        'auth/wrong-password',
        'auth/user-not-found',
        'auth/invalid-email',
      ].includes(code);
      if (purpose === 'signin' && invalidCredentials) {
        toast.error('Username or password is wrong.');
      } else {
        toast.error(String(e?.message || 'Sign-in failed').replace('Firebase: ', ''));
      }
      return false;
    } finally {
      setBusy(false);
    }
  };
  if (!ready) return <LoadingScreen />;
  if (user && !user.emailVerified) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="relative z-10 w-full max-w-sm rounded-3xl">
          <CardContent className="space-y-4 p-6 text-center">
            <div className="text-lg font-semibold">Verify your email</div>
            <p className="text-sm text-muted-foreground">Verify your email address before using Arena League. Check your inbox, then return and sign in again.</p>
            <Button className="w-full" disabled={busy} onClick={() => run(() => sendEmailVerification(auth.currentUser!), 'other')}>Resend verification email</Button>
            <Button className="w-full" variant="outline" disabled={busy} onClick={() => run(() => auth.signOut(), 'other')}>Sign out</Button>
          </CardContent>
        </Card>
      </div>
    );
  }
  if (user && (profileLoading || profileCheckedUid !== user.uid)) return <LoadingScreen />;
  if (user && playerProfile?.status === 'suspended') {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="relative z-10 w-full max-w-sm rounded-3xl">
          <CardContent className="space-y-4 p-6 text-center">
            <div className="text-lg font-semibold">Account suspended</div>
            <p className="text-sm text-muted-foreground">
              Access to this Arena League account is currently suspended. Contact support for assistance.
            </p>
            <Button className="w-full" onClick={() => user.logout().catch(() => toast.error('Could not sign out. Please try again.'))}>
              Sign out
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }
  if (user) return <>{children}</>;


  const resetPassword = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) { toast.error('Enter your email address first.'); return; }
    const sent = await run(() => sendPasswordResetEmail(auth, normalizedEmail), 'other');
    if (sent) toast.success('If an account exists for this email, a password reset link has been sent.');
  };
  const signUp = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    const result = await createUserWithEmailAndPassword(auth, normalizedEmail, password);
    toast.success('Account created. Setting up your player profile...');
    try {
      await sendEmailVerification(result.user);
      toast.success('Verification email sent. You can verify your address from your inbox.');
    } catch (verificationError) {
      // The Firebase account already exists. Do not report sign-up as failed just because
      // the verification email could not be sent (for example, due to a network issue).
      console.error('Account created but verification email could not be sent:', verificationError);
      toast.error('Account created, but the verification email could not be sent. You can resend it later.');
    }
  };
  const google = () => run(async () => {
    if (Capacitor.isNativePlatform()) {
      const clientId = (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID || '').trim();
      if (!clientId) {
        throw new Error('Google sign-in is not configured for this APK. Add the Google Web OAuth client ID as the GOOGLE_WEB_CLIENT_ID GitHub Actions secret, then rebuild.');
      }
      // This plugin requires initialize() before signIn() on Android.
      await GoogleAuth.initialize({ clientId, scopes: ['profile', 'email'] });
      const result = await GoogleAuth.signIn();
      const idToken = result?.authentication?.idToken;
      if (!idToken) throw new Error('Google did not return an ID token. Check the Android OAuth client and SHA-1 fingerprint in Firebase.');
      await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
    } else {
      await signInWithPopup(auth, new GoogleAuthProvider());
    }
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
              onClick={() => run(() => mode === 'in'
                ? signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password)
                : signUp(), mode === 'in' ? 'signin' : 'other')}>
              {mode === 'in' ? 'Sign in' : 'Create account'}
            </Button>
            <button type="button" className="w-full text-center text-xs text-muted-foreground underline" onClick={resetPassword}>
              Forgot password?
            </button>
            <button type="button" className="w-full text-center text-xs text-muted-foreground underline" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
              {mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
