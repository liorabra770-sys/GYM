# GYM – אפליקציה מותקנת לאייפון (Apple Health + כניסה עם Apple/Google)

הקבצים בתיקייה הזו עוטפים את אפליקציית ה-Web באפליקציית Expo אמיתית, ומוסיפים את מה שדפדפן לא יכול לעשות:
- **סנכרון צעדים אוטומטי מ-Apple Health** (כולל צעדים מ-Apple Watch): בכל פתיחה, בכל חזרה לאפליקציה ובלחיצה על "סנכרון עכשיו".
- **כניסה עם Apple** (עובדת ישירות באייפון) ו**כניסה עם Google**.
- **רטט בסיום מנוחה** (Taptic Engine), כי ספארי באייפון לא תומך ברטט מדף אינטרנט.

## 1. התקנה

```bash
npx create-expo-app gym-native --template blank-typescript
cd gym-native
npx expo install react-native-webview react-native-health expo-apple-authentication \
  expo-auth-session expo-crypto expo-web-browser expo-haptics expo-dev-client react-native-safe-area-context
```

מעתיקים את `healthkit.ts`, `socialAuth.ts` ו-`GymNativeShell.tsx` לתיקייה `src/`.

## 2. App.tsx

```tsx
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import GymNativeShell from './src/GymNativeShell';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <GymNativeShell />
    </SafeAreaProvider>
  );
}
```

## 3. app.json

```json
{
  "expo": {
    "name": "GYM",
    "slug": "gym-native",
    "scheme": "gym",
    "userInterfaceStyle": "dark",
    "ios": {
      "bundleIdentifier": "com.personal.gym",
      "usesAppleSignIn": true,
      "infoPlist": {
        "NSHealthShareUsageDescription": "GYM קורא את מספר הצעדים שלך כדי להציג אותם במסך הצעדים.",
        "NSHealthUpdateUsageDescription": "GYM לא כותב נתונים ל-Apple Health.",
        "NSPhotoLibraryUsageDescription": "GYM משתמש בתמונה שתבחר כתמונת הפרופיל.",
        "NSCameraUsageDescription": "GYM משתמש במצלמה כדי לצלם תמונת פרופיל."
      }
    },
    "plugins": [
      "expo-apple-authentication",
      ["react-native-health", {
        "healthSharePermission": "GYM קורא את מספר הצעדים שלך כדי להציג אותם במסך הצעדים.",
        "healthUpdatePermission": "GYM לא כותב נתונים ל-Apple Health."
      }]
    ]
  }
}
```

## 4. קובץ ‎.env

```
EXPO_PUBLIC_GYM_WEB_URL=https://הכתובת-שבה-מתארח-index.html
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=המזהה-מ-Google-Cloud-Console
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=המזהה-מ-Google-Cloud-Console
```

- את `index.html` הבנוי (מהפקודה `./build.sh` בתיקיית הקוד) מעלים לאחסון סטטי כלשהו, למשל GitHub Pages או Netlify.
- את מזהי Google יוצרים ב-Google Cloud Console ← APIs & Services ← Credentials ← OAuth client ID (אחד מסוג iOS עם ה-Bundle ID, ואחד מסוג Web).
- כניסה עם Apple לא צריכה מזהים. צריך רק חשבון Apple Developer ולהפעיל את היכולת Sign in with Apple ל-Bundle ID.

## 5. הרצה

HealthKit וכניסה עם Apple **לא עובדים ב-Expo Go**. צריך Development Build:

```bash
npx expo run:ios          # על Mac עם Xcode, אייפון מחובר
# או בענן:
npx eas build --profile development --platform ios
```

## איך זה מתחבר לאפליקציית ה-Web

| כיוון | הודעה | מה קורה |
|---|---|---|
| Web ← Native | `gym-health-steps` | הצעדים של 7 הימים האחרונים נשמרים, עם המקור "Apple Health" |
| Web ← Native | `gym-auth-result` | נכנסים לחשבון Apple/Google (נוצר אוטומטית בפעם הראשונה) |
| Native ← Web | `gym-ready` / `gym-health-sync` | האפליקציה קוראת מ-HealthKit ושולחת את הצעדים |
| Native ← Web | `gym-auth-request` | נפתח חלון ההתחברות של Apple או Google |
| Native ← Web | `gym-haptic` | רטט קצר בסיום טיימר המנוחה |
