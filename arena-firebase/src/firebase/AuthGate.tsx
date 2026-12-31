import { useState, type ReactNode } from 'react';
import { useLoadAction } from '@arena/firebase-data';
import loadMyProfile from '@/actions/loadMyProfile';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';
import { Capacitor } from '@capacitor/core';
import { arenaForgotPassword, arenaGoogleLogin, arenaLogin, arenaRegister } from './phpApi';
import { refreshAuthUser, useAuthReady, useUser } from './shim';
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);

  const run = async (operation: () => Promise<unknown>, successMessage?: string) => {
    setBusy(true);
    try {
      await operation();
      await refreshAuthUser();
      if (successMessage) toast.success(successMessage);
      return true;
    } catch (error: any) {
      toast.error(String(error?.message || 'Sign-in failed').replace('Firebase: ', ''));
      return false;
    } finally { setBusy(false); }
  };

  if (!ready) return <LoadingScreen />;
  if (user && !profileLoading && playerProfile?.status === 'suspended') {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="relative z-10 w-full max-w-sm rounded-3xl">
          <CardContent className="space-y-4 p-6 text-center">
            <div className="text-lg font-semibold">Account suspended</div>
            <p className="text-sm text-muted-foreground">Access to this Arena League account is currently suspended. Contact support for assistance.</p>
            <Button className="w-full" onClick={() => user.logout().catch(() => toast.error('Could not sign out. Please try again.'))}>Sign out</Button>
          </CardContent>
        </Card>
      </div>
    );
  }
  if (user) return <>{children}</>;

  const resetPassword = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) { toast.error('Enter your email address first.'); return; }
    await run(() => arenaForgotPassword(normalizedEmail), 'If an account exists for this email, a password reset link has been sent.');
  };

  const signUp = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    const safeUsername = (username || normalizedEmail.split('@')[0]).trim().replace(/[^A-Za-z0-9_]/g, '_').slice(0, 40);
    if (password.length < 10) { toast.error('Use a password with at least 10 characters.'); return; }
    if (safeUsername.length < 3) { toast.error('Choose a username with at least 3 characters.'); return; }
    await run(async () => {
      const result: any = await arenaRegister(normalizedEmail, password, safeUsername);
      await arenaLogin(normalizedEmail, password);
      if (result?.verification_email_sent) toast.success('Account created. A verification email has been sent.');
      else toast.success('Account created. Verify your email when the message arrives.');
    });
  };

  const signIn = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    await run(async () => {
      const session = await arenaLogin(normalizedEmail, password);
      if (!session.user.email_verified) toast.info('Verify your email to use wallet and paid tournament features.');
    });
  };

  const google = async () => {
    if (!Capacitor.isNativePlatform()) {
      toast.error('Google sign-in is available in the Android app. Use email and password in this browser.');
      return;
    }
    const clientId = (import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID || '').trim();
    if (!clientId) { toast.error('Google sign-in is not configured for this APK. Add the Google Web OAuth client ID to GitHub Actions secrets and rebuild.'); return; }
    await run(async () => {
      await GoogleAuth.initialize({ clientId, scopes: ['profile', 'email'] });
      const result = await GoogleAuth.signIn();
      const idToken = result?.authentication?.idToken;
      if (!idToken) throw new Error('Google did not return an ID token. Check the Android OAuth client and SHA-1 fingerprint.');
      await arenaGoogleLogin(idToken);
    });
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background p-4">
      <EntryScreenArt />
      <Card className="relative z-10 w-full max-w-sm rounded-3xl">
        <CardContent className="space-y-4 p-6">
          <div className="flex justify-center"><AppLogo size="lg" showWordmark /></div>
          <Button className="w-full" variant="outline" disabled={busy} onClick={google}>Continue with Google</Button>
          <div className="space-y-2">
            {mode === 'up' && <Input placeholder="Username" value={username} onChange={e => setUsername(e.target.value)} />}
            <Input type="email" autoComplete="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
            <Input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} />
            <Button className="w-full" disabled={busy || !email || !password || (mode === 'up' && password.length < 10)}
              onClick={() => mode === 'in' ? signIn() : signUp()}>
              {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}
            </Button>
            <button type="button" className="w-full text-center text-xs text-muted-foreground underline" onClick={resetPassword}>Forgot password?</button>
            <button type="button" className="w-full text-center text-xs text-muted-foreground underline" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
              {mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
