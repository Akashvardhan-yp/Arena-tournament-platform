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
      launchShowDuration: 1500,
      launchAutoHide: true,
      showSpinner: false,
      backgroundColor: '#8B25D6',
    },
  },
};
export default config;
