import type { CapacitorConfig } from '@capacitor/cli';

// OAuth client ID is injected by CI; credentials are never committed.
const config: CapacitorConfig = {
  appId: 'com.arenaleague.app',
  appName: 'Arena League',
  webDir: 'dist',
  android: { allowMixedContent: false },
  // Do not display Capacitor's default branded splash while the app starts.
  plugins: {
    GoogleAuth: {
      serverClientId: process.env.GOOGLE_WEB_CLIENT_ID || process.env.VITE_GOOGLE_WEB_CLIENT_ID || '',
      scopes: ['profile', 'email'],
      forceCodeForRefreshToken: true,
    },
    Keyboard: { resize: 'body', resizeOnFullScreen: true },
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: true,
      launchFadeOutDuration: 0,
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
      splashFullScreen: true,
      backgroundColor: '#17002f',
    },
  },
};
export default config;
