import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.rajarani.seatukulukki3d',
  appName: 'Raja Rani 3D',
  webDir: 'dist',
  server: {
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    backgroundColor: '#1b110c',
    allowMixedContent: true,
  },
};

export default config;
