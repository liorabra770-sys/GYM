/* ============================================================
   GYM – מעטפת האפליקציה המותקנת
   מציגה את אפליקציית ה-Web בתוך WebView ומחברת אותה ל:
   • Apple Health – סנכרון צעדים בכל פתיחה ובכל חזרה לאפליקציה
   • כניסה עם Apple / Google
   ============================================================ */
import React, { useCallback, useEffect, useRef } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { WebView, WebViewMessageEvent } from 'react-native-webview';

import { getDailySteps, initHealthKit } from './healthkit';
import { AuthCanceledError, ExternalProfile, signInWithApple, useGoogleSignIn } from './socialAuth';

/** כתובת שבה מתארח index.html הבנוי (למשל GitHub Pages / Netlify), מקובץ .env */
const APP_URL = process.env.EXPO_PUBLIC_GYM_WEB_URL ?? '';

type WebMessage =
  | { type: 'gym-ready' }
  | { type: 'gym-health-sync' }
  | { type: 'gym-haptic' }
  | { type: 'gym-auth-request'; provider: 'apple' | 'google' };

export default function GymNativeShell(): React.JSX.Element {
  const web = useRef<WebView>(null);
  const google = useGoogleSignIn();
  const syncing = useRef(false);

  /** שולח הודעה לאפליקציית ה-Web (היא מאזינה ל-window 'message') */
  const send = useCallback((payload: object) => {
    const js = `window.postMessage(${JSON.stringify(JSON.stringify(payload))}, '*'); true;`;
    web.current?.injectJavaScript(js);
  }, []);

  const syncHealth = useCallback(async () => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      await initHealthKit();
      const days = await getDailySteps(7);
      send({ type: 'gym-health-steps', days });
    } catch (e) {
      send({ type: 'gym-health-error', error: (e as Error).message });
    } finally {
      syncing.current = false;
    }
  }, [send]);

  const signIn = useCallback(
    async (provider: 'apple' | 'google') => {
      try {
        const profile: ExternalProfile = provider === 'apple' ? await signInWithApple() : await google.signIn();
        send({ type: 'gym-auth-result', ...profile });
      } catch (e) {
        if (e instanceof AuthCanceledError) return;
        send({ type: 'gym-auth-result', error: (e as Error).message });
      }
    },
    [google, send],
  );

  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      let msg: WebMessage;
      try {
        msg = JSON.parse(event.nativeEvent.data) as WebMessage;
      } catch {
        return;
      }
      switch (msg.type) {
        case 'gym-ready':
        case 'gym-health-sync':
          void syncHealth();
          break;
        case 'gym-haptic':
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          break;
        case 'gym-auth-request':
          if (msg.provider === 'apple' || msg.provider === 'google') void signIn(msg.provider);
          break;
      }
    },
    [signIn, syncHealth],
  );

  // סנכרון בכל חזרה לאפליקציה מהרקע
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void syncHealth();
    });
    return () => sub.remove();
  }, [syncHealth]);

  if (!APP_URL) {
    return (
      <View style={styles.missing}>
        <Text style={styles.missingText}>חסרה הכתובת EXPO_PUBLIC_GYM_WEB_URL בקובץ .env</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <WebView
        ref={web}
        source={{ uri: APP_URL }}
        onMessage={onMessage}
        originWhitelist={['https://*']}
        javaScriptEnabled
        domStorageEnabled
        allowsBackForwardNavigationGestures
        bounces={false}
        style={styles.root}
        containerStyle={styles.root}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#07080B' },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#07080B', padding: 24 },
  missingText: { color: '#D4AF63', fontSize: 16, textAlign: 'center' },
});
