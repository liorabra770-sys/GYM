/* ============================================================
   GYM – מודל נתונים, ברירות מחדל ומאגר מזון
   ============================================================ */

type SetStatus = 'done' | 'skip' | null;
type Goal = 'cut' | 'maintain' | 'bulk';
type TagKey = 'protein' | 'meat' | 'dairy' | 'parve' | 'lowcarb' | 'pre' | 'post';
type FoodUnit = 'g' | 'u';
type FoodCat = 'protein' | 'dairy' | 'carbs' | 'veg' | 'fruit' | 'fat' | 'snack';

interface Exercise {
  id: string;
  name: string;
  muscle: string;
  sets: number;
  reps: string;      // טווח חזרות, למשל "8–10"
  rest: number;      // שניות
  note: string;
}

interface Split {
  id: string;
  name: string;
  exercises: Exercise[];
}

interface SetValue { kg: string; reps: string; }

interface Session {
  splitId: string;
  start: number;
  st: Record<string, SetStatus[]>;
}

interface RecordSet { kg: number; reps: number; st: 'done' | 'skip'; }

interface WorkoutRecord {
  id: string;
  splitId: string;
  splitName: string;
  start: number;
  end: number;
  ex: { exId: string; name: string; note: string; reps: string; sets: RecordSet[] }[];
}

interface WeightEntry { id: string; date: string; kg: number; note: string; created: number; }

interface Food {
  id: string;
  name: string;
  cat: FoodCat;
  unit: FoodUnit;      // g = ערכים ל-100 גרם, u = ערכים ליחידה
  unitName?: string;   // שם היחידה (כף, סקופ, פרוסה…)
  step: number;
  def: number;         // כמות ברירת מחדל
  kcal: number; p: number; c: number; f: number;
  tags: TagKey[];
  custom?: boolean;
}

interface MealItem { id: string; foodId: string; amount: number; eaten: boolean; }
interface Meal { id: string; name: string; items: MealItem[]; }

interface Macros { kcal: number; p: number; c: number; f: number; }

interface NutritionSettings {
  goal: Goal;
  fallbackKg: number;
  override: Macros | null;
  date: string;
}

interface Profile {
  name: string;
  stepGoal: number;
  strideCm: number;
  lastHealthSync: number;
  photo?: string;
  wUnit: 'kg' | 'lb';
  dUnit: 'km' | 'mi';
  restSound: boolean;
  restHaptic: boolean;
}

type StepSource = 'manual' | 'shortcut' | 'health';
interface StepDay { n: number; src: StepSource; at: number; }

type AuthProviderName = 'email' | 'google' | 'apple';
interface Account {
  id: string;
  email: string;
  name: string;
  provider: AuthProviderName;
  salt?: string;
  hash?: string;
  created: number;
}
interface AuthSession { id: string; at: number; }

interface Rotation { splitId: string; index: number; nextId: string; at: number; }

const TAGS: Record<TagKey, string> = {
  protein: 'עתיר חלבון',
  meat: 'בשרי',
  dairy: 'חלבי',
  parve: 'פרווה',
  lowcarb: 'דל פחמימה',
  pre: 'טרום אימון',
  post: 'אחרי אימון',
};
const TAG_ORDER: TagKey[] = ['protein', 'meat', 'dairy', 'parve', 'lowcarb', 'pre', 'post'];

const CATS: Record<FoodCat, string> = {
  protein: 'חלבונים',
  dairy: 'מוצרי חלב',
  carbs: 'פחמימות',
  veg: 'ירקות',
  fruit: 'פירות',
  fat: 'שומנים ואגוזים',
  snack: 'חטיפים ותוספים',
};
const CAT_ORDER: FoodCat[] = ['protein', 'dairy', 'carbs', 'veg', 'fruit', 'fat', 'snack'];

const GOALS: Record<Goal, { label: string; proteinPerKg: number; kcalPerKg: number; fatPerKg: number; desc: string }> = {
  cut:      { label: 'חיטוב',  proteinPerKg: 2.2, kcalPerKg: 26, fatPerKg: 0.8, desc: 'גירעון קלורי מתון ושמירה על מסת שריר' },
  maintain: { label: 'תחזוקה', proteinPerKg: 1.8, kcalPerKg: 31, fatPerKg: 0.9, desc: 'שמירה על המשקל הנוכחי' },
  bulk:     { label: 'מסה',    proteinPerKg: 2.0, kcalPerKg: 35, fatPerKg: 1.0, desc: 'עודף קלורי מבוקר לבניית שריר' },
};

/* ---------- תוכנית ברירת מחדל: 4 ימים ---------- */
function ex(id: string, name: string, muscle: string, sets: number, reps: string, rest: number): Exercise {
  return { id, name, muscle, sets, reps, rest, note: '' };
}

const DEFAULT_SPLITS: Split[] = [
  { id: 'sA', name: 'חזה · יד אחורית', exercises: [
    ex('e_a1', 'לחיצת חזה במוט', 'חזה', 4, '6–8', 150),
    ex('e_a2', 'לחיצה בשיפוע עליון עם משקולות', 'חזה עליון', 3, '8–10', 120),
    ex('e_a3', 'מקבילים', 'חזה תחתון', 3, '8–12', 90),
    ex('e_a4', 'פרפר בכבלים', 'חזה', 3, '12–15', 60),
    ex('e_a5', 'פשיטת מרפקים בכבל', 'יד אחורית', 3, '10–12', 60),
    ex('e_a6', 'פרנץ׳ פרס במוט EZ', 'יד אחורית', 3, '10–12', 60),
  ]},
  { id: 'sB', name: 'גב · יד קדמית', exercises: [
    ex('e_b1', 'מתח באחיזה רחבה', 'גב רחב', 4, '6–10', 120),
    ex('e_b2', 'חתירה במוט', 'גב', 4, '8–10', 120),
    ex('e_b3', 'חתירה בכבל בישיבה', 'גב אמצעי', 3, '10–12', 90),
    ex('e_b4', 'פולאובר בכבל', 'גב רחב', 3, '12–15', 60),
    ex('e_b5', 'כפיפת מרפקים במוט', 'יד קדמית', 3, '8–10', 60),
    ex('e_b6', 'כפיפת פטישים', 'יד קדמית', 3, '10–12', 60),
  ]},
  { id: 'sC', name: 'רגליים', exercises: [
    ex('e_c1', 'סקוואט במוט', 'ארבע ראשי', 4, '6–8', 150),
    ex('e_c2', 'דדליפט רומני', 'ירך אחורית', 3, '8–10', 120),
    ex('e_c3', 'לחיצת רגליים', 'ארבע ראשי', 3, '10–12', 90),
    ex('e_c4', 'מכרעים בהליכה', 'ישבן', 3, '10–12', 90),
    ex('e_c5', 'כפיפת ברכיים במכונה', 'ירך אחורית', 3, '10–12', 60),
    ex('e_c6', 'תאומים בעמידה', 'תאומים', 4, '12–15', 45),
  ]},
  { id: 'sD', name: 'כתפיים · כתף אחורית · בטן', exercises: [
    ex('e_d1', 'לחיצת כתפיים בעמידה', 'כתפיים', 4, '6–8', 120),
    ex('e_d2', 'הרחקה לצדדים עם משקולות', 'כתף אמצעית', 4, '12–15', 60),
    ex('e_d3', 'פייס פול', 'כתף אחורית', 3, '12–15', 60),
    ex('e_d4', 'פרפר הפוך במכונה', 'כתף אחורית', 3, '12–15', 60),
    ex('e_d5', 'שרגים עם משקולות', 'טרפזים', 3, '10–12', 60),
    ex('e_d6', 'הרמות רגליים בתלייה', 'בטן', 3, '10–15', 60),
  ]},
];

/* תבנית חלופית – פאזת "ידיים · כתפיים · חזה · רגליים" */
const PHASE_SPLITS: Split[] = [
  { id: 'pA', name: 'ידיים', exercises: [
    ex('p_a1', 'כפיפת מרפקים במוט', 'יד קדמית', 4, '8–10', 75),
    ex('p_a2', 'לחיצת חזה צרה', 'יד אחורית', 4, '6–8', 120),
    ex('p_a3', 'כפיפה בשיפוע עם משקולות', 'יד קדמית', 3, '10–12', 60),
    ex('p_a4', 'פשיטת מרפקים מעל הראש בכבל', 'יד אחורית', 3, '10–12', 60),
    ex('p_a5', 'כפיפת פטישים', 'זרוע', 3, '10–12', 60),
  ]},
  { id: 'pB', name: 'כתפיים', exercises: [
    ex('p_b1', 'לחיצת כתפיים עם משקולות', 'כתפיים', 4, '8–10', 120),
    ex('p_b2', 'הרחקה לצדדים בכבל', 'כתף אמצעית', 4, '12–15', 60),
    ex('p_b3', 'פרפר הפוך', 'כתף אחורית', 3, '12–15', 60),
    ex('p_b4', 'חתירה אנכית', 'כתפיים', 3, '10–12', 75),
  ]},
  { id: 'pC', name: 'חזה', exercises: [
    ex('p_c1', 'לחיצת חזה במוט', 'חזה', 4, '6–8', 150),
    ex('p_c2', 'לחיצה בשיפוע עליון', 'חזה עליון', 3, '8–10', 120),
    ex('p_c3', 'פרפר במכונה', 'חזה', 3, '12–15', 60),
    ex('p_c4', 'מקבילים', 'חזה תחתון', 3, '8–12', 90),
  ]},
  { id: 'pD', name: 'רגליים', exercises: [
    ex('p_d1', 'סקוואט במוט', 'ארבע ראשי', 4, '6–8', 150),
    ex('p_d2', 'דדליפט רומני', 'ירך אחורית', 3, '8–10', 120),
    ex('p_d3', 'האק סקוואט', 'ארבע ראשי', 3, '10–12', 90),
    ex('p_d4', 'תאומים בישיבה', 'תאומים', 4, '12–15', 45),
  ]},
];

/* ---------- מאגר מזון (ערכים ל-100 ג׳ או ליחידה) ---------- */
function food(id: string, name: string, cat: FoodCat, unit: FoodUnit, def: number, step: number,
              kcal: number, p: number, c: number, f: number, tags: TagKey[], unitName?: string): Food {
  return { id, name, cat, unit, def, step, kcal, p, c, f, tags, unitName };
}

const FOODS: Food[] = [
  // חלבונים
  food('chicken', 'חזה עוף (מבושל)', 'protein', 'g', 150, 10, 165, 31, 0, 3.6, ['protein', 'meat', 'lowcarb', 'post']),
  food('turkey', 'חזה הודו (מבושל)', 'protein', 'g', 150, 10, 135, 30, 0, 1, ['protein', 'meat', 'lowcarb', 'post']),
  food('thigh', 'פרגית (מבושלת)', 'protein', 'g', 150, 10, 209, 26, 0, 11, ['protein', 'meat', 'lowcarb']),
  food('beef5', 'בקר טחון 5% (מבושל)', 'protein', 'g', 150, 10, 170, 26, 0, 7, ['protein', 'meat', 'lowcarb']),
  food('entrecote', 'סטייק אנטריקוט', 'protein', 'g', 200, 10, 271, 25, 0, 19, ['protein', 'meat', 'lowcarb']),
  food('salmon', 'סלמון אפוי', 'protein', 'g', 150, 10, 206, 22, 0, 12, ['protein', 'parve', 'lowcarb']),
  food('tuna', 'טונה במים (מסוננת)', 'protein', 'g', 100, 10, 116, 26, 0, 1, ['protein', 'parve', 'lowcarb', 'post']),
  food('tilapia', 'פילה אמנון', 'protein', 'g', 150, 10, 128, 26, 0, 2.7, ['protein', 'parve', 'lowcarb']),
  food('egg', 'ביצה L', 'protein', 'u', 2, 1, 78, 6.3, 0.6, 5.3, ['protein', 'parve', 'lowcarb'], 'ביצה'),
  food('eggwhite', 'חלבון ביצה', 'protein', 'g', 100, 10, 52, 11, 0.7, 0.2, ['protein', 'parve', 'lowcarb', 'post']),
  food('tofu', 'טופו', 'protein', 'g', 150, 10, 144, 15, 3, 9, ['protein', 'parve', 'lowcarb']),
  // מוצרי חלב
  food('cottage', 'קוטג׳ 5%', 'dairy', 'g', 125, 25, 95, 11, 3, 5, ['protein', 'dairy', 'lowcarb']),
  food('proyog', 'יוגורט חלבון', 'dairy', 'g', 200, 50, 60, 10, 4.5, 0.2, ['protein', 'dairy', 'post']),
  food('greek', 'יוגורט יווני 2%', 'dairy', 'g', 150, 50, 73, 10, 4, 2, ['protein', 'dairy']),
  food('white5', 'גבינה לבנה 5%', 'dairy', 'g', 100, 25, 98, 9, 3.5, 5, ['dairy', 'lowcarb']),
  food('bulgarit', 'גבינה בולגרית 5%', 'dairy', 'g', 50, 10, 120, 17, 1, 5, ['protein', 'dairy', 'lowcarb']),
  food('yellow9', 'גבינה צהובה 9%', 'dairy', 'g', 40, 10, 215, 32, 1, 9, ['protein', 'dairy', 'lowcarb']),
  food('milk1', 'חלב 1%', 'dairy', 'g', 250, 50, 42, 3.4, 4.8, 1, ['dairy']),
  food('whey', 'אבקת חלבון', 'dairy', 'u', 1, 0.5, 120, 24, 3, 1.5, ['protein', 'dairy', 'lowcarb', 'post'], 'סקופ'),
  // פחמימות
  food('rice', 'אורז לבן (מבושל)', 'carbs', 'g', 200, 10, 130, 2.7, 28, 0.3, ['parve', 'pre', 'post']),
  food('brownrice', 'אורז מלא (מבושל)', 'carbs', 'g', 200, 10, 112, 2.3, 23.5, 0.8, ['parve']),
  food('pasta', 'פסטה (מבושלת)', 'carbs', 'g', 200, 10, 158, 5.8, 31, 0.9, ['parve', 'pre']),
  food('quinoa', 'קינואה (מבושלת)', 'carbs', 'g', 180, 10, 120, 4.4, 21, 1.9, ['parve']),
  food('sweetpotato', 'בטטה אפויה', 'carbs', 'g', 200, 10, 90, 2, 21, 0.2, ['parve', 'pre']),
  food('potato', 'תפוח אדמה אפוי', 'carbs', 'g', 200, 10, 93, 2.5, 21, 0.1, ['parve', 'post']),
  food('oats', 'שיבולת שועל', 'carbs', 'g', 50, 10, 389, 16.9, 66, 6.9, ['parve', 'pre']),
  food('bread', 'לחם מלא', 'carbs', 'u', 2, 1, 75, 3.5, 13, 1, ['parve'], 'פרוסה'),
  food('pita', 'פיתה', 'carbs', 'u', 1, 0.5, 165, 5.5, 33, 0.7, ['parve', 'pre'], 'פיתה'),
  food('ricecake', 'פריכית אורז', 'carbs', 'u', 3, 1, 35, 0.8, 7.3, 0.3, ['parve', 'pre'], 'פריכית'),
  food('couscous', 'קוסקוס (מבושל)', 'carbs', 'g', 180, 10, 112, 3.8, 23, 0.2, ['parve']),
  food('bulgur', 'בורגול (מבושל)', 'carbs', 'g', 180, 10, 83, 3, 18.6, 0.2, ['parve']),
  food('lentils', 'עדשים (מבושלות)', 'carbs', 'g', 150, 10, 116, 9, 20, 0.4, ['parve']),
  food('chickpeas', 'גרגירי חומוס (מבושלים)', 'carbs', 'g', 150, 10, 164, 8.9, 27, 2.6, ['parve']),
  // ירקות
  food('salad', 'סלט ירקות קצוץ', 'veg', 'g', 150, 25, 20, 1, 4, 0.2, ['parve', 'lowcarb']),
  food('broccoli', 'ברוקולי מאודה', 'veg', 'g', 150, 25, 35, 2.4, 7, 0.4, ['parve', 'lowcarb']),
  food('greenbeans', 'שעועית ירוקה', 'veg', 'g', 150, 25, 31, 1.8, 7, 0.2, ['parve', 'lowcarb']),
  food('cucumber', 'מלפפון', 'veg', 'g', 100, 25, 15, 0.7, 3.6, 0.1, ['parve', 'lowcarb']),
  food('tomato', 'עגבנייה', 'veg', 'g', 100, 25, 18, 0.9, 3.9, 0.2, ['parve', 'lowcarb']),
  food('peppers', 'פלפל אדום', 'veg', 'g', 100, 25, 31, 1, 6, 0.3, ['parve', 'lowcarb']),
  // פירות
  food('banana', 'בננה', 'fruit', 'u', 1, 1, 105, 1.3, 27, 0.4, ['parve', 'pre'], 'בננה'),
  food('apple', 'תפוח', 'fruit', 'u', 1, 1, 95, 0.5, 25, 0.3, ['parve', 'pre'], 'תפוח'),
  food('dates', 'תמר מג׳הול', 'fruit', 'u', 2, 1, 66, 0.4, 18, 0, ['parve', 'pre', 'post'], 'תמר'),
  food('strawberry', 'תותים', 'fruit', 'g', 150, 25, 32, 0.7, 7.7, 0.3, ['parve', 'lowcarb']),
  food('blueberry', 'אוכמניות', 'fruit', 'g', 100, 25, 57, 0.7, 14.5, 0.3, ['parve']),
  // שומנים ואגוזים
  food('olive', 'שמן זית', 'fat', 'u', 1, 0.5, 119, 0, 0, 13.5, ['parve', 'lowcarb'], 'כף'),
  food('tahini', 'טחינה גולמית', 'fat', 'u', 1, 0.5, 90, 2.6, 3, 8, ['parve', 'lowcarb'], 'כף'),
  food('avocado', 'אבוקדו', 'fat', 'g', 70, 10, 160, 2, 8.5, 14.7, ['parve', 'lowcarb']),
  food('almonds', 'שקדים', 'fat', 'g', 25, 5, 579, 21, 22, 50, ['parve', 'lowcarb']),
  food('walnuts', 'אגוזי מלך', 'fat', 'g', 20, 5, 654, 15, 14, 65, ['parve', 'lowcarb']),
  food('pb', 'חמאת בוטנים', 'fat', 'u', 1, 0.5, 94, 4, 3, 8, ['parve', 'lowcarb'], 'כף'),
  // חטיפים ותוספים
  food('protbar', 'חטיף חלבון', 'snack', 'u', 1, 1, 200, 20, 20, 7, ['protein', 'dairy', 'post'], 'חטיף'),
  food('darkchoc', 'שוקולד מריר 70%', 'snack', 'g', 20, 10, 598, 7.8, 46, 43, ['parve']),
  food('honey', 'דבש', 'snack', 'u', 1, 0.5, 64, 0, 17, 0, ['parve', 'pre'], 'כפית'),
];

function mi(foodId: string, amount: number): MealItem {
  return { id: 'mi_' + foodId + '_' + Math.random().toString(36).slice(2, 7), foodId, amount, eaten: false };
}

function emptyMeals(): Meal[] {
  return ['ארוחת בוקר', 'ארוחת ביניים', 'טרום אימון', 'אחרי אימון', 'ארוחת צהריים', 'ארוחת ערב']
    .map((name, i) => ({ id: 'm' + (i + 1), name, items: [] as MealItem[] }));
}

function defaultMeals(): Meal[] {
  return [
    { id: 'm1', name: 'ארוחת בוקר', items: [mi('egg', 2), mi('bread', 2), mi('cottage', 125), mi('salad', 150)] },
    { id: 'm2', name: 'ארוחת ביניים', items: [mi('proyog', 200), mi('apple', 1)] },
    { id: 'm3', name: 'טרום אימון', items: [mi('oats', 50), mi('banana', 1)] },
    { id: 'm4', name: 'אחרי אימון', items: [mi('whey', 1), mi('dates', 2)] },
    { id: 'm5', name: 'ארוחת צהריים', items: [mi('chicken', 200), mi('rice', 200), mi('broccoli', 150), mi('olive', 1)] },
    { id: 'm6', name: 'ארוחת ערב', items: [mi('salmon', 150), mi('sweetpotato', 200), mi('salad', 150)] },
  ];
}
