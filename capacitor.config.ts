/**
 * Capacitor configuration for building native Android Studio APK (`npx cap add android`).
 * Web build outputs static files into `dist/` with relative asset paths (`base: './'`).
 */
export interface CapacitorAppConfig {
  appId: string;
  appName: string;
  webDir: string;
  server?: {
    androidScheme?: 'http' | 'https';
    cleartext?: boolean;
  };
  android?: {
    backgroundColor?: string;
    allowMixedContent?: boolean;
    captureInput?: boolean;
    webContentsDebuggingEnabled?: boolean;
  };
  plugins?: Record<string, Record<string, unknown>>;
}

const config: CapacitorAppConfig = {
  appId: 'com.familymusicnight.emojiquiz',
  appName: 'Family Music Night',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#10131C',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#10131C',
      showSpinner: false,
    },
  },
};

export default config;
