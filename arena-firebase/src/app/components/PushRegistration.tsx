import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { db } from '@/firebase/config';
import { useUser } from '@/firebase/shim';

export default function PushRegistration() {
  const user = useUser();
  const navigate = useNavigate();

  useEffect(() => {
    // Native Firebase Messaging is configured only when CI receives and validates
    // the Android google-services.json secret. Do not invoke the native push plugin
    // in APKs built without that configuration: authentication and app startup must
    // remain independent from this optional integration.
    if (!Capacitor.isNativePlatform() || import.meta.env.VITE_NATIVE_FIREBASE_ENABLED !== 'true' || !user) return;
    let active = true;
    const listeners: Array<{ remove: () => Promise<void> }> = [];
    const start = async () => {
      try {
        if (Capacitor.getPlatform() === 'android') {
          await PushNotifications.createChannel({
            id: 'arena_updates',
            name: 'Arena League updates',
            description: 'Tournament, wallet and account updates',
            importance: 4,
            visibility: 1,
            sound: 'default',
          });
        }
        listeners.push(await PushNotifications.addListener('registration', async token => {
          if (!active || !user) return;
          await setDoc(doc(db, 'device_tokens', user.uid), {
            uid: user.uid,
            token: token.value,
            platform: Capacitor.getPlatform(),
            updated_at: serverTimestamp(),
          }, { merge: true });
        }));
        listeners.push(await PushNotifications.addListener('registrationError', error => {
          if (import.meta.env.DEV) console.warn('Push registration failed', error);
        }));
        listeners.push(await PushNotifications.addListener('pushNotificationActionPerformed', action => {
          const path = String(action.notification.data?.url || '/notifications');
          navigate(path.startsWith('/') ? path : '/notifications');
        }));
        let permission = await PushNotifications.checkPermissions();
        if (permission.receive === 'prompt') permission = await PushNotifications.requestPermissions();
        if (permission.receive !== 'granted') return;
        await PushNotifications.register();
      } catch (error) {
        if (import.meta.env.DEV) console.warn('Push notifications are unavailable', error);
      }
    };
    void start();
    return () => {
      active = false;
      listeners.forEach(listener => { void listener.remove(); });
    };
  }, [user?.uid, navigate]);
  return null;
}
