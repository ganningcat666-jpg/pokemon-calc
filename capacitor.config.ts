import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.pokecalc.app',
  appName: '寶可夢傷害計算器',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
};

export default config;
