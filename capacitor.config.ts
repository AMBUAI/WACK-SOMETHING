import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.wacksomething.game',
  appName: 'Wack Something',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#101736',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
