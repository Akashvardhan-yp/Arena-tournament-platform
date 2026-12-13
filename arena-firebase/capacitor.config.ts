import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.arenaleague.app',
  appName: 'Arena League',
  webDir: 'dist',
  android: { allowMixedContent: false },
  plugins: { SplashScreen: { launchShowDuration: 800, backgroundColor: '#fdf7ff' } },
};
export default config;
