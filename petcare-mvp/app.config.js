// Adds the sign-in pieces to app.json's settings at build time.
// - Sign in with Apple: the iOS capability (EAS turns it on for the app id when it builds).
// - Google sign-in: needs the iOS client id's reversed form as a URL scheme, so it is only added
//   once EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID is set for the build. Without it the Google button stays hidden.
const appJson = require('./app.json');

module.exports = () => {
  const config = { ...appJson.expo };
  const plugins = [...(config.plugins ?? []), 'expo-apple-authentication'];
  const iosClientId = (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '').trim();
  if (iosClientId) {
    const id = iosClientId.replace(/\.apps\.googleusercontent\.com$/, '');
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme: `com.googleusercontent.apps.${id}` }]);
  }
  config.plugins = plugins;
  config.ios = { ...config.ios, usesAppleSignIn: true };
  return config;
};
