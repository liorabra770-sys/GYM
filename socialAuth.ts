/* ============================================================
   GYM – כניסה עם Apple ו-Google באפליקציה המותקנת
   דורש: expo-apple-authentication, expo-auth-session, expo-crypto, expo-web-browser
   ============================================================ */
import { useCallback } from 'react';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';

WebBrowser.maybeCompleteAuthSession();

export interface ExternalProfile {
  provider: 'apple' | 'google';
  sub: string;          // מזהה המשתמש הקבוע אצל הספק
  email: string | null;
  name: string | null;
}

export class AuthCanceledError extends Error {
  constructor() {
    super('ההתחברות בוטלה');
  }
}

/** כניסה עם Apple – עובדת ישירות באייפון, בלי שרת ובלי מפתחות. */
export async function signInWithApple(): Promise<ExternalProfile> {
  const available = await AppleAuthentication.isAvailableAsync();
  if (!available) throw new Error('כניסה עם Apple לא זמינה במכשיר הזה');
  try {
    const c = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    const name = [c.fullName?.givenName, c.fullName?.familyName].filter(Boolean).join(' ') || null;
    // Apple מחזירה שם ואימייל רק בכניסה הראשונה; המזהה (user) קבוע תמיד
    return { provider: 'apple', sub: c.user, email: c.email ?? null, name };
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new AuthCanceledError();
    throw new Error('הכניסה עם Apple נכשלה');
  }
}

/** כניסה עם Google. מזהי ה-Client נלקחים ממשתני הסביבה (קובץ .env). */
export function useGoogleSignIn(): { ready: boolean; signIn: () => Promise<ExternalProfile> } {
  const [request, , promptAsync] = Google.useAuthRequest({
    iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  });

  const signIn = useCallback(async (): Promise<ExternalProfile> => {
    if (!request) throw new Error('הכניסה עם Google עדיין לא מוכנה. בדוק את מזהי ה-Client בקובץ .env');
    const res = await promptAsync();
    if (res.type === 'cancel' || res.type === 'dismiss') throw new AuthCanceledError();
    if (res.type !== 'success') throw new Error('הכניסה עם Google נכשלה');
    const token = res.authentication?.accessToken ?? res.params.access_token;
    if (!token) throw new Error('לא התקבל אישור מ-Google');
    const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) throw new Error('לא הצלחנו לקבל את פרטי החשבון מ-Google');
    const u = (await r.json()) as { sub: string; email?: string; name?: string };
    return { provider: 'google', sub: u.sub, email: u.email ?? null, name: u.name ?? null };
  }, [request, promptAsync]);

  return { ready: !!request, signIn };
}
