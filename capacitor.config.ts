// Capacitor configuration for packaging Apex Drive Simulator as a native Android APK / iOS app.
// To build a native Android APK locally with Android Studio:
//   1. npm install @capacitor/core @capacitor/cli @capacitor/android
//   2. npm run build
//   3. npx cap add android && npx cap sync android && npx cap open android
// Or package your live published URL directly into a signed APK in ~2 minutes via https://www.pwabuilder.com

const config = {
  appId: 'com.apexdrivesim.game',
  appName: 'Apex Drive Simulator',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  android: {
    backgroundColor: '#020617',
    allowMixedContent: false,
  },
  ios: {
    backgroundColor: '#020617',
    contentInset: 'never',
  },
};

export default config;
