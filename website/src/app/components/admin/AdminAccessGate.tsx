import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { auth } from '@/firebase/config';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AdminAccessGate({ children }: { children: React.ReactNode }) {
  const [user,setUser]=useState(auth.currentUser); const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [error,setError]=useState(''); const [busy,setBusy]=useState(false); const [allowed,setAllowed]=useState(false);
  useEffect(()=>onAuthStateChanged(auth,async u=>{setUser(u);setAllowed(false);if(u){try{const token=await u.getIdTokenResult(true);const roles=(token.claims.roles as string[]|undefined)||[];setAllowed(roles.some(r=>['admin','moderator'].includes(r.toLowerCase())));}catch{setAllowed(false);}}}),[]);
  async function login(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{await signInWithEmailAndPassword(auth,email.trim(),password);}catch(err:any){setError(err?.message||'Sign in failed');}finally{setBusy(false);}}
  async function resetPassword(){if(!email.trim()){setError('Enter your email address first.');return;}setBusy(true);setError('');try{await sendPasswordResetEmail(auth,email.trim());setError('Password reset email sent. Check your inbox.');}catch(err:any){setError(err?.message||'Could not send reset email.');}finally{setBusy(false);}}
  if(user&&allowed)return <>{children}</>;
  return <main className="min-h-screen grid place-items-center bg-neutral-50 p-4"><Card className="w-full max-w-md"><CardHeader><CardTitle>Website administrator sign in</CardTitle><p className="text-sm text-muted-foreground">Use an account that has the Firebase admin role.</p></CardHeader><CardContent>{user&&!allowed?<div className="space-y-3"><p className="text-sm text-red-600">This account does not have administrator access.</p><Button variant="outline" onClick={()=>signOut(auth)}>Sign out</Button></div>:<form onSubmit={login} className="space-y-3"><Input type="email" autoComplete="username" placeholder="Admin email" value={email} onChange={e=>setEmail(e.target.value)} required/><Input type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} required/>{error&&<p className="text-sm text-red-600">{error}</p>}<Button className="w-full" disabled={busy}>{busy?'Signing in…':'Sign in'}</Button><button type="button" className="w-full text-sm underline text-muted-foreground" disabled={busy} onClick={resetPassword}>Forgot password?</button></form>}</CardContent></Card></main>;
}
