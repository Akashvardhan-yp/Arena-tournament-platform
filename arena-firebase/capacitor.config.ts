import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.arenaleague.app',
  appName: 'Arena League',
  webDir: 'dist',
  android: { allowMixedContent: false },
  // Do not display Capacitor's default branded splash while the app starts.
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: true,
      showSpinner: false,
      backgroundColor: '#8B25D6',
    },
  },
};
export default config;
