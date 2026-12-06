/* ============================================================
   GYM – לוגיקת האפליקציה (TypeScript)
   כל הנתונים נשמרים ב-localStorage במכשיר.
   ============================================================ */
(() => {
  /* ---------------- כלי עזר ---------------- */
  const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
  const ds = (el: HTMLElement | null | undefined, key: string): string => (el && el.dataset[key]) || '';
  const esc = (v: unknown): string =>
    String(v ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[ch]);
  const pad = (n: number): string => String(n).padStart(2, '0');
  const uid = (p = ''): string => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const num = (v: unknown): number => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const round = (n: number, d = 0): number => { const m = Math.pow(10, d); return Math.round(n * m) / m; };
  const fmt = (n: number, d = 0): string => n.toLocaleString('he-IL', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const signed = (n: number, d = 1): string => {
    const r = round(n, d);
    return `<bdi dir="ltr">${r > 0 ? '+' : r < 0 ? '−' : '±'}${fmt(Math.abs(r), d)}</bdi>`;
  };
  const dur = (ms: number): string => {
    const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };
  const todayStr = (): string => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const parseDay = (s: string): Date => { const [y, m, d] = s.split('-').map(Number); return new Date(y || 2000, (m || 1) - 1, d || 1); };
  const fmtDay = (s: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string =>
    new Intl.DateTimeFormat('he-IL', o).format(parseDay(s));
  const fmtTs = (ts: number, o: Intl.DateTimeFormatOptions): string => new Intl.DateTimeFormat('he-IL', o).format(new Date(ts));
  const LET = 'ABCDEFGHIJKLMNOP';
  const icon = (name: string, cls = 'i'): string => `<svg class="${cls}"><use href="#i-${name}"/></svg>`;

  /* ---------------- אחסון ---------------- */
  function load<T>(k: string, d: T): T {
    try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; }
  }
  function save(k: string, v: unknown): void {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* אחסון לא זמין – ממשיכים בזיכרון */ }
  }
  function loadRaw(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
  function storageKeys(): string[] {
    const out: string[] = [];
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k) out.push(k); } } catch { /* ignore */ }
    return out;
  }

  /* ---------------- חשבונות והתחברות ---------------- */
  const AUTH_ACC = 'gym.auth.accounts', AUTH_SES = 'gym.auth.session';
  const KEY_NAMES = ['profile', 'splits', 'activeSplit', 'setLog', 'session', 'history', 'weights', 'weightGoal', 'nutri', 'meals', 'customFoods', 'steps', 'rotation'];
  const nsOf = (accountId: string): string => `gym2.${accountId}.`;
  let accounts: Account[] = load<Account[]>(AUTH_ACC, []);
  let authSes: AuthSession | null = load<AuthSession | null>(AUTH_SES, null);
  if (authSes && authSes.id !== 'guest' && !accounts.some(a => a.id === authSes!.id)) authSes = null;

  // נתונים מגרסה קודמת (לפני חשבונות) עוברים למצב אורח, כדי ששום דבר לא יאבד
  (function migrateLegacy(): void {
    const g = nsOf('guest');
    if (KEY_NAMES.some(n => loadRaw(g + n) !== null)) return;
    KEY_NAMES.forEach(n => {
      const v = loadRaw('gym2.' + n);
      if (v !== null) { try { localStorage.setItem(g + n, v); localStorage.removeItem('gym2.' + n); } catch { /* ignore */ } }
    });
  })();
  const hasData = (accountId: string): boolean => KEY_NAMES.some(n => loadRaw(nsOf(accountId) + n) !== null);
  function copyData(from: string, to: string): void {
    KEY_NAMES.forEach(n => { const v = loadRaw(nsOf(from) + n); if (v !== null) { try { localStorage.setItem(nsOf(to) + n, v); } catch { /* ignore */ } } });
  }

  const NS = nsOf(authSes ? authSes.id : '__none');
  const K = {
    profile: NS + 'profile', splits: NS + 'splits', active: NS + 'activeSplit', setLog: NS + 'setLog',
    session: NS + 'session', history: NS + 'history', weights: NS + 'weights', weightGoal: NS + 'weightGoal',
    nutri: NS + 'nutri', meals: NS + 'meals', foods: NS + 'customFoods', steps: NS + 'steps', rotation: NS + 'rotation',
  };

  /* ---------------- מצב ---------------- */
  const isGuest = !!authSes && authSes.id === 'guest';
  let profile: Profile = Object.assign({ name: '', stepGoal: 10000, strideCm: 75, lastHealthSync: 0, wUnit: 'kg', dUnit: 'km', restSound: true, restHaptic: true } as Profile,
    load<Partial<Profile>>(K.profile, { name: isGuest ? loadRaw('gymName') || '' : '' }));
  profile.wUnit = 'kg'; profile.dUnit = 'km'; // יחידות קבועות: ק״ג וק״מ
  let splits: Split[] = load<Split[]>(K.splits, clone(DEFAULT_SPLITS));
  let activeSplit: string = load<string>(K.active, splits[0] ? splits[0].id : '');
  let setLog: Record<string, SetValue[]> = load(K.setLog, {});
  let ses: Session | null = load<Session | null>(K.session, null);
  let history: WorkoutRecord[] = load<WorkoutRecord[]>(K.history, []);
  let weights: WeightEntry[] = load<WeightEntry[]>(K.weights, []);
  let weightGoal: number = load<number>(K.weightGoal, 0);
  let nutri: NutritionSettings = load<NutritionSettings>(K.nutri, { goal: 'cut', fallbackKg: 0, override: null, date: todayStr() });
  let meals: Meal[] = load<Meal[]>(K.meals, emptyMeals());
  let customFoods: Food[] = load<Food[]>(K.foods, []);
  let stepLog: Record<string, StepDay> = load<Record<string, StepDay>>(K.steps, {});
  /** מצביע הסבב: היום האחרון שהושלם ומיקומו ברשימה ברגע הסיום */
  let rotation: Rotation | null = load<Rotation | null>(K.rotation, null);

  // העברת היסטוריה מגרסה 1 (רק למצב אורח – שם נשמרו הנתונים הישנים)
  if (isGuest && !loadRaw(K.history)) {
    const old = load<{ title: string; start: number; end: number; ex: { name: string; note?: string; sets: RecordSet[] }[] }[]>('gymHistory', []);
    if (old.length) {
      history = old.map(r => ({ id: uid('w'), splitId: '', splitName: r.title, start: r.start, end: r.end,
        ex: r.ex.map(e => ({ exId: '', name: e.name, note: e.note || '', reps: '', sets: e.sets })) }));
      save(K.history, history);
    }
  }
  if (ses && !splits.some(s => s.id === ses!.splitId)) ses = null;

  const saveSplits = () => save(K.splits, splits);
  const saveSes = () => save(K.session, ses);
  const saveLog = () => save(K.setLog, setLog);
  const saveHist = () => save(K.history, history);
  const saveWeights = () => save(K.weights, weights);
  const saveNutri = () => save(K.nutri, nutri);
  const saveMeals = () => save(K.meals, meals);
  const saveFoods = () => save(K.foods, customFoods);
  const saveProfile = () => save(K.profile, profile);
  const saveSteps = () => save(K.steps, stepLog);

  /* מצב ממשק */
  let current = 'home';
  let wMode: 'train' | 'plan' | 'history' = 'train';
  let summaryId = '';
  let openEx = '';
  const noteOpen = new Set<string>();
  let manageOpen = '';
  let weightRange: 30 | 90 | 0 = 90;
  let tagFilter: TagKey | '' = '';
  let overrideOpen = false;
  let rest: { end: number; total: number } | null = null;
  let restHide = 0, toastT = 0;
  let weightRO: ResizeObserver | null = null;

  /* ---------------- עזרי נתונים ---------------- */
  const splitById = (id: string): Split | undefined => splits.find(s => s.id === id);
  const findEx = (id: string): { ex: Exercise; split: Split } | null => {
    for (const s of splits) { const e = s.exercises.find(x => x.id === id); if (e) return { ex: e, split: s }; }
    return null;
  };
  const targetReps = (e: Exercise): number => parseInt(e.reps, 10) || 10;
  const topReps = (e: Exercise | { reps: string }): number => {
    const m = String(e.reps).match(/(\d+)\D+(\d+)/); return m ? parseInt(m[2], 10) : parseInt(e.reps, 10) || 0;
  };

  function logOf(e: Exercise): SetValue[] {
    let L = setLog[e.id];
    if (!L) { L = setLog[e.id] = []; }
    while (L.length < e.sets) { const prev = L[L.length - 1]; L.push({ kg: prev ? prev.kg : '', reps: prev ? prev.reps : '' }); }
    if (L.length > e.sets) L.length = e.sets;
    return L;
  }
  function stOf(e: Exercise): SetStatus[] {
    if (!ses) return [];
    let st = ses.st[e.id];
    if (!st) st = ses.st[e.id] = [];
    while (st.length < e.sets) st.push(null);
    if (st.length > e.sets) st.length = e.sets;
    return st;
  }

  function sesStats() {
    const r = { done: 0, skip: 0, total: 0, vol: 0 };
    if (!ses) return r;
    const s = splitById(ses.splitId); if (!s) return r;
    for (const e of s.exercises) {
      const st = stOf(e), L = logOf(e);
      st.forEach((v, i) => { r.total++; if (v === 'done') { r.done++; r.vol += num(L[i].kg) * num(L[i].reps); } else if (v === 'skip') r.skip++; });
    }
    return r;
  }

  function recStats(r: WorkoutRecord) {
    const o = { done: 0, skip: 0, total: 0, reps: 0, vol: 0 };
    r.ex.forEach(e => e.sets.forEach(s => { o.total++; if (s.st === 'done') { o.done++; o.reps += s.reps; o.vol += s.kg * s.reps; } else o.skip++; }));
    return o;
  }

  interface ExHist { rec: WorkoutRecord; top: number; topReps: number; vol: number; e1rm: number; done: number; total: number; allTop: boolean; }
  function exHistory(exId: string, name: string): ExHist[] {
    const out: ExHist[] = [];
    for (const r of history) {
      const e = r.ex.find(x => (exId && x.exId === exId) || (!x.exId && x.name === name));
      if (!e) continue;
      const done = e.sets.filter(s => s.st === 'done');
      if (!done.length) continue;
      let top = 0, tReps = 0, vol = 0, e1 = 0;
      done.forEach(s => {
        vol += s.kg * s.reps;
        if (s.kg > top || (s.kg === top && s.reps > tReps)) { top = s.kg; tReps = s.reps; }
        e1 = Math.max(e1, s.kg * (1 + s.reps / 30));
      });
      const tr = topReps(e);
      out.push({ rec: r, top, topReps: tReps, vol, e1rm: e1, done: done.length, total: e.sets.length,
        allTop: tr > 0 && done.length === e.sets.length && done.every(s => s.reps >= tr) });
    }
    return out; // מהחדש לישן
  }

  const dayStr = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (s: string, n: number): string => { const d = parseDay(s); d.setDate(d.getDate() + n); return dayStr(d); };
  const stepsOn = (d: string): number => (stepLog[d] ? stepLog[d].n : 0);
  function stepMetrics(n: number): { km: number; kcal: number; min: number; kg: number } {
    const lw = latestWeight(); const kg = lw ? lw.kg : 75;
    return { km: (n * (profile.strideCm || 75)) / 100000, kcal: n * kg * 0.0005, min: Math.round(n / 100), kg };
  }
  /* --- יחידות מידה (האחסון תמיד בק״ג ובק״מ) --- */
  const LB_PER_KG = 2.20462, KM_PER_MI = 1.60934;
  const isLb = (): boolean => profile.wUnit === 'lb';
  const WU = (): string => (isLb() ? 'ליב׳' : 'ק״ג');
  const wOut = (kg: number): number => (isLb() ? kg * LB_PER_KG : kg);
  const wIn = (v: number): number => (isLb() ? v / LB_PER_KG : v);
  const fw = (kg: number, d = 1): string => fmt(round(wOut(kg), d), d);
  const kgField = (v: string): string => (v === '' ? '' : String(round(wOut(num(v)), isLb() ? 1 : 2)));
  const isMi = (): boolean => profile.dUnit === 'mi';
  const DU = (): string => (isMi() ? 'מייל' : 'ק״מ');
  const dOut = (km: number): number => (isMi() ? km / KM_PER_MI : km);
  const plateStep = (): string => (isLb() ? '5 ליב׳' : '2.5 ק״ג');

  function setSteps(date: string, n: number, src: StepSource): void {
    const v = Math.max(0, Math.min(150000, Math.round(n)));
    if (v === 0) delete stepLog[date]; else stepLog[date] = { n: v, src, at: Date.now() };
  }

  const sortedWeights = (): WeightEntry[] => weights.slice().sort((a, b) => a.date === b.date ? a.created - b.created : a.date < b.date ? -1 : 1);
  const latestWeight = (): WeightEntry | null => { const w = sortedWeights(); return w.length ? w[w.length - 1] : null; };

  const allFoods = (): Food[] => FOODS.concat(customFoods);
  const foodById = (id: string): Food | undefined => allFoods().find(f => f.id === id);
  function macrosOf(f: Food, amount: number): Macros {
    const k = f.unit === 'g' ? amount / 100 : amount;
    return { kcal: f.kcal * k, p: f.p * k, c: f.c * k, f: f.f * k };
  }
  const amountLabel = (f: Food, a: number): string => f.unit === 'g' ? `${fmt(a)} ג׳` : `${fmt(a, 1)} ${esc(f.unitName || 'יח׳')}`;

  function autoTargets(): Macros & { kg: number; fromLog: boolean } {
    const lw = latestWeight();
    const kg = lw ? lw.kg : nutri.fallbackKg;
    const g = GOALS[nutri.goal];
    const p = Math.round(kg * g.proteinPerKg);
    const kcal = Math.round((kg * g.kcalPerKg) / 10) * 10;
    const f = Math.round(kg * g.fatPerKg);
    const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
    return { kcal, p, c, f, kg, fromLog: !!lw };
  }
  const targets = (): Macros => nutri.override || autoTargets();

  function mealTotals(onlyEaten: boolean, list: Meal[] = meals): Macros {
    const t: Macros = { kcal: 0, p: 0, c: 0, f: 0 };
    list.forEach(m => m.items.forEach(it => {
      if (onlyEaten && !it.eaten) return;
      const f = foodById(it.foodId); if (!f) return;
      const x = macrosOf(f, it.amount); t.kcal += x.kcal; t.p += x.p; t.c += x.c; t.f += x.f;
    }));
    return t;
  }

  function checkNewDay(): void {
    const t = todayStr();
    if (nutri.date !== t) {
      meals.forEach(m => m.items.forEach(it => { it.eaten = false; }));
      nutri.date = t; saveNutri(); saveMeals();
    }
  }

  /* ---------------- טוסט, חלונות ואישור ---------------- */
  function toast(msg: string): void {
    const t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = window.setTimeout(() => t.classList.remove('on'), 2400);
  }

  let modalClose: (() => void) | null = null;
  function openModal(html: string, onClose?: () => void): void {
    $('modalBody').innerHTML = html;
    $('modal').classList.add('on');
    document.body.classList.add('lock');
    modalClose = onClose || null;
    const first = $('modalBody').querySelector<HTMLElement>('[autofocus]');
    if (first) window.setTimeout(() => first.focus(), 60);
  }
  function closeModal(): void {
    $('modal').classList.remove('on');
    document.body.classList.remove('lock');
    const cb = modalClose; modalClose = null;
    if (cb) cb();
  }

  let confirmCb: (() => void) | null = null;
  function ask(title: string, text: string, ok: string, cb: () => void, danger = false): void {
    $('confT').textContent = title; $('confP').textContent = text;
    const b = $('confOk'); b.textContent = ok; b.classList.toggle('danger', danger);
    confirmCb = cb; $('conf').classList.add('on');
  }

  /* ---------------- ניווט ---------------- */
  const TABS = [
    { v: 'home', label: 'ראשי', icon: 'home' },
    { v: 'workouts', label: 'אימונים', icon: 'barbell' },
    { v: 'nutrition', label: 'תזונה', icon: 'apple' },
    { v: 'steps', label: 'צעדים', icon: 'steps' },
  ];
  const PARENT: Record<string, string> = { weight: 'home', profile: 'home', summary: 'workouts' };
  const RENDER: Record<string, () => void> = {
    home: renderHome, workouts: renderWorkouts, nutrition: renderNutrition, steps: renderSteps,
    weight: renderWeight, profile: renderProfile, summary: renderSummary,
    auth: renderAuth,
  };

  function show(v: string, push: boolean): void {
    if (v === 'manage') { wMode = 'plan'; v = 'workouts'; }
    else if (v === 'history') { wMode = 'history'; v = 'workouts'; }
    else if (v === 'workouts') { wMode = 'train'; openEx = ''; }
    else if (v === 'settings') v = 'profile';
    if (!RENDER[v]) v = 'home';
    if (!authSes) v = 'auth';
    else if (v === 'auth') v = 'home';
    document.body.classList.toggle('auth-mode', v === 'auth');
    current = v;
    document.querySelectorAll<HTMLElement>('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
    const tab = PARENT[v] || v;
    document.querySelectorAll<HTMLElement>('#tabs button').forEach(b => b.setAttribute('aria-selected', String(ds(b, 'v') === tab)));
    if (v !== 'weight' && weightRO) { weightRO.disconnect(); weightRO = null; }
    RENDER[v]();
    window.scrollTo(0, 0);
    const hashName = v === 'workouts' && wMode !== 'train' ? (wMode === 'plan' ? 'manage' : 'history') : v === 'profile' ? 'settings' : v;
    if (push && location.hash !== '#' + hashName) history_push(hashName);
  }
  function history_push(v: string): void { try { window.history.pushState(null, '', '#' + v); } catch { /* מסגרת מוגבלת */ } }

  const subBar = (title: string, back: string, extra = ''): string =>
    `<div class="bar"><button class="back" data-act="go" data-v="${back}">${icon('back')}חזרה</button><h1>${title}</h1><div class="bar-x">${extra}</div></div>`;
  const brand = (gear = false): string =>
    `<header class="brand sm"><div class="row"><i class="ln"></i><b class="logo" aria-label="GYM"><span>G</span><span>Y</span><span>M</span></b><i class="ln"></i></div>${gear ? `<button class="gear" data-act="go" data-v="profile" aria-label="הגדרות">${icon('gear')}</button>` : ''}</header>`;

  /* ================= תמונת פרופיל ================= */
  const PHOTO_MAX = 256;

  function avatarBtn(name: string, size: '' | 'sm' = ''): string {
    const initial = esc((name.trim() || 'א').charAt(0));
    return `<button class="ava${size ? ' ' + size : ''}" data-act="photo" aria-label="${profile.photo ? 'ניהול תמונת הפרופיל' : 'העלאת תמונת פרופיל'}">
      ${profile.photo ? `<img src="${esc(profile.photo)}" alt="תמונת הפרופיל">` : `<span>${initial}</span>`}
      <i class="cam" aria-hidden="true">${icon('camera')}</i></button>`;
  }

  function loadImage(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('לא הצלחנו לקרוא את התמונה. נסה תמונה בפורמט JPG או PNG.')); };
      img.src = url;
    });
  }

  /** חיתוך לריבוע מהמרכז, הקטנה הדרגתית ל-256×256 ודחיסה ל-JPEG */
  async function compressPhoto(file: File): Promise<string> {
    if (file.type && !file.type.startsWith('image/')) throw new Error('הקובץ שנבחר אינו תמונה.');
    if (file.size > 30 * 1024 * 1024) throw new Error('התמונה גדולה מדי. בחר תמונה קטנה יותר.');
    const img = await loadImage(file);
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) throw new Error('לא הצלחנו לקרוא את התמונה.');
    const side = Math.min(w, h);
    let src: CanvasImageSource = img;
    let sx = (w - side) / 2, sy = (h - side) / 2, sSide = side;
    // הקטנה בחצאים לאיכות טובה יותר מתמונות מצלמה גדולות
    while (sSide / 2 >= PHOTO_MAX * 2) {
      const half = Math.round(sSide / 2);
      const c = document.createElement('canvas'); c.width = c.height = half;
      const cx = c.getContext('2d'); if (!cx) throw new Error('הדפדפן לא תומך בעיבוד תמונה.');
      cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high';
      cx.drawImage(src, sx, sy, sSide, sSide, 0, 0, half, half);
      src = c; sx = 0; sy = 0; sSide = half;
    }
    const out = Math.min(PHOTO_MAX, Math.round(sSide));
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = out;
    const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('הדפדפן לא תומך בעיבוד תמונה.');
    ctx.fillStyle = '#14161C'; ctx.fillRect(0, 0, out, out); // רקע כהה לתמונות שקופות
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, sx, sy, sSide, sSide, 0, 0, out, out);
    let data = canvas.toDataURL('image/jpeg', 0.8);
    if (data.length > 120000) data = canvas.toDataURL('image/jpeg', 0.65);
    return data;
  }

  /** שומר או מסיר את התמונה; מחזיר false אם אין מקום באחסון */
  function setPhoto(data: string | null): boolean {
    const prev = profile.photo;
    if (data) profile.photo = data; else delete profile.photo;
    try { localStorage.setItem(K.profile, JSON.stringify(profile)); }
    catch {
      if (prev) profile.photo = prev; else delete profile.photo;
      toast('אין מספיק מקום בדפדפן לשמירת התמונה');
      return false;
    }
    if (current === 'home' || current === 'profile') rerender();
    return true;
  }

  function pickPhoto(): void {
    const inp = $<HTMLInputElement>('photoInput');
    inp.value = '';
    inp.click();
  }

  function photoSheet(): void {
    if (!profile.photo) { pickPhoto(); return; }
    openModal(`<div class="pnl photo-sheet"><h2>תמונת הפרופיל</h2>
      <div class="ava xl"><img src="${esc(profile.photo)}" alt="תמונת הפרופיל"></div>
      <div class="btns"><button class="btn gold" data-act="pickPhoto">${icon('camera')}החלף תמונה</button><button class="btn" data-act="closeModal">סגירה</button></div>
      <button class="link-danger" data-act="removePhoto">${icon('trash')}הסר תמונה</button></div>`);
  }

  /* ================= מסך ראשי ================= */
  /**
   * האימון הבא בסבב: היום שאחרי היום האחרון שהושלם, לפי הסדר הנוכחי של הימים.
   * שינוי שם או סדר – הסבב ממשיך מהיום שהושלם. יום שנמחק – ממשיכים מהמיקום שבו היה.
   */
  function nextSplit(): Split | undefined {
    if (!splits.length) return undefined;
    if (ses) return splitById(ses.splitId);
    let rot = rotation;
    if (!rot) {
      const last = history.find(r => splitById(r.splitId));
      if (!last) return splits[0];
      rot = { splitId: last.splitId, index: splits.findIndex(sp => sp.id === last.splitId), nextId: '', at: last.end };
    }
    const i = splits.findIndex(sp => sp.id === rot!.splitId);
    if (i >= 0) return splits[(i + 1) % splits.length];
    // היום שהושלם נמחק: ממשיכים ליום שהיה אחריו, ואם גם הוא לא קיים – לפי המיקום
    return splitById(rot.nextId) || splits[Math.max(0, rot.index) % splits.length];
  }

  function advanceRotation(done: Split): void {
    const idx = splits.findIndex(sp => sp.id === done.id);
    rotation = { splitId: done.id, index: idx, nextId: splits.length ? splits[(idx + 1) % splits.length].id : '', at: Date.now() };
    save(K.rotation, rotation);
    const nx = nextSplit();
    if (nx) { activeSplit = nx.id; save(K.active, activeSplit); }
  }

  function nextWorkoutCard(): string {
    const nx = nextSplit();
    if (!nx) return `<section class="nextw empty"><div><small>האימון הבא להיום</small><b>עדיין אין תוכנית אימונים</b></div>
      <button class="btn gold" data-act="go" data-v="manage">${icon('plus')}יצירת תוכנית</button></section>`;
    const i = splits.indexOf(nx);
    const muscles = Array.from(new Set(nx.exercises.map(e => e.muscle).filter(Boolean))).slice(0, 4);
    const sets = nx.exercises.reduce((a, e) => a + e.sets, 0);
    const lastOfThis = history.find(r => r.splitId === nx.id);
    const order = splits.map((sp, k) => `<i class="${sp.id === nx.id ? 'on' : ''}${rotation && sp.id === rotation.splitId ? ' done' : ''}">${LET[k]}</i>`).join('');
    return `<section class="nextw${ses ? ' live' : ''}">
      <div class="nw-top"><small>${ses ? 'אימון פעיל עכשיו' : 'האימון הבא להיום'}</small><span class="nw-order" aria-label="סדר הסבב">${order}</span></div>
      <div class="nw-main"><span class="nw-let">${LET[i]}</span>
        <div><b>${esc(nx.name)}</b><small>${muscles.length ? muscles.map(esc).join(' · ') : 'אין תרגילים עדיין'}</small></div></div>
      <p class="nw-meta">${nx.exercises.length} תרגילים · ${sets} סטים · כ-${Math.round(sets * 2.4)} דק׳${lastOfThis ? ` · בפעם הקודמת ${fmtTs(lastOfThis.end, { day: 'numeric', month: 'short' })}` : ''}</p>
      <button class="go" data-act="goNext" data-id="${nx.id}">${icon('play')}${ses ? 'חזרה לאימון' : 'לאימון'}</button>
    </section>`;
  }

  function renderHome(): void {
    checkNewDay();
    const name = profile.name.trim() || 'אלוף';
    const t = targets(), eat = mealTotals(true);
    const lw = latestWeight(), sw = sortedWeights();
    const prev = sw.length > 1 ? sw[sw.length - 2] : null;
    const nx = nextSplit();
    const sNow = stepsOn(todayStr()), sm = stepMetrics(sNow);
    const steps = { now: sNow, km: sm.km, kcal: Math.round(sm.kcal), min: sm.min };
    const goal = profile.stepGoal || 10000;
    const pct = Math.min(Math.round(steps.now / goal * 100), 100);
    const left = Math.max(goal - steps.now, 0);
    const cards = [
      { v: 'nutrition', ic: 'fork', t: 'תפריט תזונה', s: t.p ? `חלבון ${fmt(Math.round(eat.p))}/${fmt(t.p)} ג׳ היום` : 'הזן משקל לחישוב יעדים' },
      { v: 'weight', ic: 'scale', t: 'מעקב משקל', s: lw ? `${fw(lw.kg)} ${WU()}${prev ? ' · ' + signed(wOut(lw.kg - prev.kg)) : ''}` : 'הוסף שקילה ראשונה' },
      { v: 'workouts', ic: 'barbell', t: 'תוכנית אימונים', s: ses ? 'אימון פעיל עכשיו' : nx ? `הבא: ${esc(nx.name)}` : 'אין ימי אימון' },
      { v: 'history', ic: 'chart', t: 'היסטוריית אימונים', s: `${history.length} אימונים שהושלמו` },
      { v: 'steps', ic: 'steps', t: 'צעדים', s: `${fmt(sNow)} מתוך ${fmt(goal)} היום` },
      { v: 'profile', ic: 'user', t: 'פרופיל והגדרות', s: 'משקל גוף, מטרה וחשבון' },
    ];
    $('v-home').innerHTML = `
      <header class="brand"><div class="row"><i class="ln"></i><b class="logo" aria-label="GYM"><span>G</span><span>Y</span><span>M</span></b><i class="ln"></i></div><small>כוח · משמעת · התקדמות</small>
        <button class="gear" data-act="go" data-v="profile" aria-label="הגדרות">${icon('gear')}</button></header>
      <div class="greet">
        <div><p>ברוך שובך,</p><h1><span>${esc(name)}</span><button class="ib sm" data-act="editName" aria-label="שינוי שם">${icon('edit')}</button></h1>
          <time>${new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</time></div>
        ${avatarBtn(name)}
      </div>
      <h2 class="sec">המרכז שלך</h2>
      <div class="grid">${cards.map(c => `<button class="card" data-act="go" data-v="${c.v}"><div class="top"><div class="ic">${icon(c.ic)}</div>${icon('chev')}</div><div class="tx"><h3>${c.t}</h3><span>${c.s}</span></div></button>`).join('')}</div>
      ${nextWorkoutCard()}
      <h2 class="sec">פעילות היום</h2>
      <button class="steps" data-act="go" data-v="steps" aria-label="צעדים היום – מעבר ללשונית צעדים">
        <div class="hd"><div><span class="si">${icon('steps')}</span><h3>צעדים היום</h3></div><div><span class="pct">${pct}%</span>${icon('chev', 'i c')}</div></div>
        <div class="val"><strong>${fmt(steps.now)}</strong><span>מתוך ${fmt(goal)}</span></div>
        <div class="track"><div class="fill" id="stepFill"></div></div>
        <p class="rem${left ? '' : ' ok'}">${left ? `נותרו ${fmt(left)} צעדים ליעד היומי` : 'כל הכבוד! עמדת ביעד היומי'}</p>
        <div class="stats"><div>${icon('pin')}<b>${fmt(steps.km, 1)}</b><small>ק״מ</small></div><div>${icon('flame')}<b>${fmt(steps.kcal)}</b><small>קק״ל</small></div><div>${icon('clock')}<b>${steps.min}</b><small>דק׳ פעילות</small></div></div>
      </button>
`;
    requestAnimationFrame(() => requestAnimationFrame(() => { const f = document.getElementById('stepFill'); if (f) f.style.width = pct + '%'; }));
  }

  function nameSheet(): void {
    openModal(`<form class="pnl" data-form="name"><h2>איך לקרוא לך?</h2><p class="muted">השם יופיע בברכה במסך הראשי.</p>
      <input class="inp" name="name" maxlength="20" autocomplete="given-name" placeholder="השם שלך" value="${esc(profile.name)}" autofocus>
      <div class="btns"><button class="btn gold" type="submit">שמירה</button><button class="btn" type="button" data-act="closeModal">ביטול</button></div></form>`);
  }

  /* ================= אימונים ================= */
  function wHead(): string {
    const tabs: [typeof wMode, string][] = [['train', 'אימון'], ['plan', 'ניהול תוכנית'], ['history', 'היסטוריה']];
    return brand() + `<div class="seg wseg" role="tablist" aria-label="אימונים">${tabs.map(([m, l]) =>
      `<button role="tab" data-act="wMode" data-m="${m}" aria-selected="${wMode === m}">${l}</button>`).join('')}</div>`;
  }

  function renderWorkouts(): void {
    if (wMode === 'plan') { renderManage(); return; }
    if (wMode === 'history') { renderHistory(); return; }
    const el = $('v-workouts');
    if (ses) activeSplit = ses.splitId;
    if (!splitById(activeSplit)) activeSplit = splits[0] ? splits[0].id : '';
    const sp = splitById(activeSplit);
    if (!sp) {
      el.innerHTML = wHead() + `<div class="empty"><p>עדיין אין ימי אימון.</p><button class="btn gold" data-act="go" data-v="manage">יצירת תוכנית</button></div>`;
      return;
    }
    if (openEx && !sp.exercises.some(e => e.id === openEx)) openEx = '';
    const sets = sp.exercises.reduce((a, e) => a + e.sets, 0);
    const cols = Math.min(splits.length, 4);
    el.innerHTML = wHead() + `
      <div class="splits" style="grid-template-columns:repeat(${cols},minmax(0,1fr))" role="tablist" aria-label="ימי אימון">
        ${splits.map((s, i) => `<button role="tab" data-act="split" data-id="${s.id}" aria-selected="${s.id === sp.id}"><b>${LET[i]}</b><span>${esc(s.name)}</span></button>`).join('')}
      </div>
      <div class="whd"><div><h2>${esc(sp.name)}</h2><p>${sp.exercises.length} תרגילים · ${sets} סטים · כ-${Math.round(sets * 2.4)} דק׳</p></div>
        ${ses ? '<span class="live">באימון</span>' : ''}</div>
      <div class="exl${ses ? ' act' : ''}" id="exList"></div>
      ${sp.exercises.length ? '' : `<div class="empty"><p>אין תרגילים ביום הזה.</p><button class="btn gold" data-act="manageSplit" data-id="${sp.id}">הוספת תרגילים</button></div>`}
      <p class="mock">הקילוגרמים, החזרות וההערות שתזין נשמרים לאימון הבא.</p>
      <div class="rest" id="rest" role="status" aria-live="polite"><div>
        <div class="r1">${icon('timer')}<span id="restLbl">מנוחה</span><b id="restT">00:00</b></div>
        <div class="rt"><i id="restBar"></i></div>
        <div class="r2"><button data-act="rest" data-d="-15"><span dir="ltr">−15</span> שנ׳</button><button data-act="rest" data-d="15"><span dir="ltr">+15</span> שנ׳</button><button class="rs" data-act="rest" data-d="skip">דלג מנוחה</button></div>
      </div></div>
      <div class="wbar"><div id="wBar"></div></div>`;
    renderExList(); renderBar();
    if (rest) { $('rest').classList.add('on'); tickRest(); }
  }

  /** הביצוע האחרון שנרשם לתרגיל (סטים שבוצעו בלבד) */
  function lastSetsOf(e: Exercise): RecordSet[] | null {
    for (const r of history) {
      const x = r.ex.find(y => (y.exId && y.exId === e.id) || (!y.exId && y.name === e.name));
      if (x && x.sets.some(st => st.st === 'done')) return x.sets;
    }
    return null;
  }

  function renderExList(): void {
    const sp = splitById(activeSplit); const box = document.getElementById('exList');
    if (!sp || !box) return;
    const act = !!ses;
    box.innerHTML = sp.exercises.map((e, n) => {
      const L = logOf(e), st = act ? stOf(e) : [];
      const doneN = st.filter(v => v === 'done').length;
      const complete = act && st.length > 0 && st.every(v => v);
      const open = openEx === e.id;
      const h = exHistory(e.id, e.name)[0];
      const lastSets = lastSetsOf(e);
      const rows = L.map((s, i) => {
        const v = st[i];
        return `<div class="set ${v === 'done' ? 's-done' : v === 'skip' ? 's-skip' : ''}">
          <span class="sl">סט ${pad(i + 1)}${(() => { const ls = lastSets && lastSets[i]; return ls && ls.st === 'done' ? `<small><bdi dir="ltr">${fw(ls.kg)}×${ls.reps}</bdi></small>` : '<small>—</small>'; })()}</span>
          <input inputmode="decimal" aria-label="${WU()} סט ${i + 1}" data-in="set" data-ex="${e.id}" data-i="${i}" data-f="kg" value="${esc(kgField(s.kg))}" placeholder="${WU()}">
          <input inputmode="numeric" aria-label="חזרות סט ${i + 1}" data-in="set" data-ex="${e.id}" data-i="${i}" data-f="reps" value="${esc(s.reps)}" placeholder="${targetReps(e)}">
          ${act ? `<div class="mk"><button data-act="mark" data-m="done" data-ex="${e.id}" data-i="${i}" aria-label="סט ${i + 1} בוצע" aria-pressed="${v === 'done'}">${icon('check')}</button><button data-act="mark" data-m="skip" data-ex="${e.id}" data-i="${i}" aria-label="דלג על סט ${i + 1}" aria-pressed="${v === 'skip'}">${icon('skip')}</button></div>` : ''}
        </div>`;
      }).join('');
      return `<article class="ex${open ? ' open' : ''}${complete ? ' complete' : ''}">
        <button class="exh" data-act="toggleEx" data-ex="${e.id}" aria-expanded="${open}">
          <span class="num">${complete ? '✓' : pad(n + 1)}</span>
          <span class="exn"><b>${esc(e.name)}${e.note ? `<span class="hasnote" aria-label="יש הערה">${icon('note')}</span>` : ''}</b><small>${esc(e.muscle)} · ${e.sets} סטים · ${esc(e.reps)} חזרות · מנוחה ${e.rest} שנ׳</small>${h ? `<em class="lastp">אחרון: <bdi dir="ltr">${fw(h.top)}×${h.topReps}</bdi> ${WU()}${h.allTop ? ' · <i class="up">להעלות משקל</i>' : ''}</em>` : ''}</span>
          ${act ? `<span class="prog">${doneN}/${st.length}</span>` : ''}${icon('chev')}
        </button>
        <div class="exb">
          <div class="sh"><span>סט · קודם</span><span>${WU()}</span><span>חזרות</span>${act ? '<span>סימון</span>' : ''}</div>
          ${rows}
          <div class="exa">
            <button data-act="addSet" data-ex="${e.id}">${icon('plus')}סט</button>
            <button data-act="delSet" data-ex="${e.id}" ${e.sets < 2 ? 'disabled' : ''}>${icon('minus')}סט</button>
            <button data-act="exHist" data-ex="${e.id}">${icon('chart')}היסטוריה</button>
            ${lastSets ? `<button data-act="fillLast" data-ex="${e.id}">${icon('rep')}מילוי מהאימון הקודם</button>` : ''}
            <button class="nb" data-act="note" data-ex="${e.id}">${icon('note')}הערה לתרגיל</button>
          </div>
          ${noteOpen.has(e.id) || e.note ? `<textarea class="note" data-in="exNote" data-ex="${e.id}" placeholder="למשל: אחיזה צרה יותר, לעלות 2.5 ק״ג בפעם הבאה">${esc(e.note)}</textarea>` : ''}
        </div>
      </article>`;
    }).join('');
  }

  function renderBar(): void {
    const box = document.getElementById('wBar'); if (!box) return;
    const sp = splitById(activeSplit);
    if (!ses) {
      box.innerHTML = sp && sp.exercises.length ? `<button class="go" data-act="startW">${icon('play')}התחל אימון</button>` : '';
      return;
    }
    const c = sesStats();
    box.innerHTML = `<div class="run"><div class="clk"><b id="elapsed">${dur(Date.now() - ses.start)}</b><small id="runInfo">${c.done}/${c.total} סטים · ${fmt(Math.round(wOut(c.vol)))} ${WU()} נפח</small></div><button class="end" data-act="endW">סיים אימון</button></div>`;
  }

  function startWorkout(): void {
    const sp = splitById(activeSplit); if (!sp) return;
    primeAudio();
    ses = { splitId: sp.id, start: Date.now(), st: {} };
    sp.exercises.forEach(e => { ses!.st[e.id] = new Array(e.sets).fill(null); logOf(e); });
    openEx = '';
    saveSes(); saveLog(); renderWorkouts();
    toast('האימון התחיל. בהצלחה!');
  }

  function markSet(exId: string, i: number, val: 'done' | 'skip'): void {
    const f = findEx(exId); if (!f || !ses) return;
    primeAudio();
    const st = stOf(f.ex);
    st[i] = st[i] === val ? null : val;
    if (st[i] === 'done') {
      const s = logOf(f.ex)[i];
      if (s.reps === '') { s.reps = String(targetReps(f.ex)); saveLog(); }
      const c = sesStats();
      if (c.done + c.skip < c.total) startRest(f.ex.rest);
    }
    if (st.every(v => v) && openEx === exId) openEx = ''; // תרגיל שהושלם נסגר; הבא נפתח רק בלחיצה
    saveSes(); renderExList(); renderBar();
  }

  /* --- התראת סיום מנוחה: צליל ורטט לפי ההעדפות --- */
  let audioCtx: AudioContext | null = null;
  function primeAudio(): void {
    if (!profile.restSound) return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!audioCtx && AC) audioCtx = new AC();
      if (audioCtx && audioCtx.state === 'suspended') void audioCtx.resume();
    } catch { /* אין תמיכה בשמע */ }
  }
  function beep(): void {
    if (!audioCtx) return;
    const ctx = audioCtx, t0 = ctx.currentTime;
    [0, 0.24].forEach((dt, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = i ? 1046.5 : 880;
      g.gain.setValueAtTime(0.0001, t0 + dt);
      g.gain.exponentialRampToValueAtTime(0.3, t0 + dt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.2);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0 + dt); o.stop(t0 + dt + 0.22);
    });
  }
  function restAlert(): void {
    if (profile.restSound) beep();
    if (profile.restHaptic) {
      if (isNative()) postNative({ type: 'gym-haptic' });
      else { try { if (navigator.vibrate) navigator.vibrate([180, 80, 180]); } catch { /* לא נתמך */ } }
    }
  }

  function startRest(sec: number): void {
    clearTimeout(restHide);
    rest = { end: Date.now() + sec * 1000, total: sec * 1000 };
    const r = document.getElementById('rest');
    if (r) { r.classList.add('on'); r.classList.remove('over'); $('restLbl').textContent = 'מנוחה'; }
    tickRest();
  }
  function stopRest(): void {
    rest = null; clearTimeout(restHide);
    const r = document.getElementById('rest'); if (r) r.classList.remove('on', 'over');
  }
  function tickRest(): void {
    if (!rest) return;
    const r = document.getElementById('rest'); if (!r) return;
    const left = rest.end - Date.now();
    if (left <= 0) {
      if (!r.classList.contains('over')) {
        r.classList.add('over');
        $('restLbl').textContent = 'יאללה, לסט הבא!';
        $('restT').textContent = '00:00';
        $('restBar').style.width = '0%';
        restAlert();
        restHide = window.setTimeout(stopRest, 3500);
      }
      return;
    }
    $('restT').textContent = dur(left + 999);
    $('restBar').style.width = Math.max(0, Math.min(100, (left / rest.total) * 100)) + '%';
  }

  function endWorkout(): void {
    const c = sesStats();
    const open = c.total - c.done - c.skip;
    if (!c.done) {
      ask('לבטל את האימון?', 'עוד לא סימנת אף סט כבוצע, ולכן האימון לא יישמר.', 'ביטול אימון', () => { ses = null; saveSes(); stopRest(); renderWorkouts(); }, true);
      return;
    }
    if (open > 0) ask('לסיים את האימון?', `נשארו ${open} סטים לא מסומנים. הם ייספרו כסטים שדולגו.`, 'סיים אימון', finishWorkout);
    else finishWorkout();
  }

  function finishWorkout(): void {
    if (!ses) return;
    const sp = splitById(ses.splitId); if (!sp) { ses = null; saveSes(); return; }
    const rec: WorkoutRecord = {
      id: uid('w'), splitId: sp.id, splitName: sp.name, start: ses.start, end: Date.now(),
      ex: sp.exercises.map(e => {
        const L = logOf(e), st = stOf(e);
        return { exId: e.id, name: e.name, note: e.note, reps: e.reps,
          sets: L.map((s, i) => ({ kg: num(s.kg), reps: num(s.reps), st: (st[i] === 'done' ? 'done' : 'skip') as 'done' | 'skip' })) };
      }),
    };
    history.unshift(rec); saveHist();
    ses = null; saveSes(); stopRest();
    advanceRotation(sp);
    summaryId = rec.id;
    show('summary', true);
  }

  function exHistSheet(exId: string): void {
    const f = findEx(exId); if (!f) return;
    const h = exHistory(exId, f.ex.name);
    if (!h.length) {
      openModal(`<div class="pnl"><h2>${esc(f.ex.name)}</h2><p class="muted">עדיין אין אימונים שהושלמו עם התרגיל הזה. אחרי האימון הראשון תראה כאן את ההתקדמות.</p><div class="btns"><button class="btn" data-act="closeModal">סגירה</button></div></div>`);
      return;
    }
    const best = Math.max(...h.map(x => x.top));
    const bestE = Math.max(...h.map(x => x.e1rm));
    const chron = h.slice(0, 10).reverse();
    const maxTop = Math.max(...chron.map(x => x.top), 1);
    const last = h[0], before = h[1];
    const tip = last.allTop
      ? `השלמת את כל הסטים בטווח העליון (${esc(f.ex.reps)}). באימון הבא כדאי להעלות ${plateStep()}.`
      : before && last.top > before.top ? `עלית ${signed(wOut(last.top - before.top))} ${WU()} מהאימון הקודם. כל הכבוד!`
      : 'כדי להתקדם: הגע לטווח החזרות העליון בכל הסטים, ואז העלה משקל.';
    openModal(`<div class="pnl"><h2>${esc(f.ex.name)}</h2><p class="muted">${esc(f.ex.muscle)} · עומס מתקדם</p>
      <div class="kpis"><div><b>${fw(best)}</b><small>שיא משקל (${WU()})</small></div><div><b>${fmt(Math.round(wOut(bestE)))}</b><small>1RM משוער</small></div><div><b>${h.length}</b><small>אימונים</small></div></div>
      <p class="tip">${icon('spark')}${tip}</p>
      <h3 class="h3">משקל עבודה מוביל לאורך זמן</h3>
      <div class="hbars">${chron.map(x => `<div class="hb"><span class="hbv">${fw(x.top)}</span><i style="height:${Math.max(6, Math.round((x.top / maxTop) * 100))}%"></i><small>${fmtTs(x.rec.end, { day: 'numeric', month: 'numeric' })}</small></div>`).join('')}</div>
      <table class="tbl"><thead><tr><th>תאריך</th><th>סט מוביל</th><th>נפח</th><th>סטים</th></tr></thead><tbody>
      ${h.map((x, i) => { const nx = h[i + 1]; return `<tr><td>${fmtTs(x.rec.end, { day: 'numeric', month: 'short' })}</td><td><bdi>${fw(x.top)}×${x.topReps}</bdi>${nx ? ` <small class="${x.top >= nx.top ? 'pos' : 'neg'}">${signed(wOut(x.top - nx.top))}</small>` : ''}</td><td>${fmt(Math.round(wOut(x.vol)))}</td><td>${x.done}/${x.total}</td></tr>`; }).join('')}
      </tbody></table>
      <div class="btns"><button class="btn" data-act="closeModal">סגירה</button></div></div>`);
  }

  /* --- השוואות משקל משעשעות --- */
  interface LiftThing { kg: number; one: string; many: string; fem: boolean; fact: string; }
  const LIFT_THINGS: LiftThing[] = [
    { kg: 4.5, one: 'חתול בית', many: 'חתולי בית', fem: false, fact: 'חתול בית ממוצע שוקל כ-4.5 ק״ג' },
    { kg: 30, one: 'לברדור', many: 'לברדורים', fem: false, fact: 'לברדור בוגר שוקל כ-30 ק״ג' },
    { kg: 80, one: 'מקרר', many: 'מקררים', fem: false, fact: 'מקרר ביתי שוקל כ-80 ק״ג' },
    { kg: 180, one: 'אופנוע', many: 'אופנועים', fem: false, fact: 'אופנוע כביש שוקל כ-180 ק״ג' },
    { kg: 250, one: 'פסנתר', many: 'פסנתרים', fem: false, fact: 'פסנתר זקוף שוקל כ-250 ק״ג' },
    { kg: 500, one: 'סוס', many: 'סוסים', fem: false, fact: 'סוס ממוצע שוקל כ-500 ק״ג' },
    { kg: 650, one: 'פרה', many: 'פרות', fem: true, fact: 'פרה ממוצעת שוקלת כ-650 ק״ג' },
    { kg: 1000, one: 'מכונית קטנה', many: 'מכוניות קטנות', fem: true, fact: 'מכונית עירונית שוקלת כ-1,000 ק״ג' },
    { kg: 2300, one: 'קרנף', many: 'קרנפים', fem: false, fact: 'קרנף לבן שוקל כ-2,300 ק״ג' },
    { kg: 6000, one: 'פיל אפריקאי', many: 'פילים אפריקאים', fem: false, fact: 'פיל אפריקאי בוגר שוקל כ-6,000 ק״ג' },
    { kg: 12000, one: 'אוטובוס', many: 'אוטובוסים', fem: false, fact: 'אוטובוס עירוני ריק שוקל כ-12,000 ק״ג' },
    { kg: 41000, one: 'מטוס נוסעים', many: 'מטוסי נוסעים', fem: false, fact: 'מטוס נוסעים בינוני ריק שוקל כ-41,000 ק״ג' },
  ];
  const HYPE: Record<'top' | 'mid' | 'low', string[]> = {
    top: ['הברזלים פחדו ממך היום.', 'מכונה. פשוט מכונה.', 'ככה נראה מישהו שלא מוותר.', 'השרירים שלך שולחים תודה.', 'אימון של אלופים. תתגאה.'],
    mid: ['ממשיכים לבנות, סט אחרי סט.', 'עוד צעד אחד קדימה.', 'הגוף שלך כבר מרגיש את זה.', 'ההתמדה הזו תשתלם.'],
    low: ['הגעת, וזה כבר ניצחון.', 'כל התחלה נספרת. בפעם הבאה עוד קצת.', 'מחר חוזרים חזקים יותר.'],
  };
  const seedOf = (id: string): number => Array.from(id).reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);

  function liftComparison(volKg: number): { big: string; line: string } {
    if (volKg <= 0) return { big: 'עוד לא הרמת', line: 'באימון הזה לא נרשם משקל. חתול בית שוקל כ-4.5 ק״ג, אז בפעם הבאה מתחילים ממנו.' };
    let t = LIFT_THINGS[0];
    for (const x of LIFT_THINGS) if (volKg >= x.kg) t = x;
    const n = volKg / t.kg;
    const total = `הרמת בסך הכול ${fmt(Math.round(volKg))} ק״ג.`;
    if (volKg < LIFT_THINGS[0].kg) return { big: `כמעט ${t.one} ${t.fem ? 'שלמה' : 'שלם'}`, line: `${total} ${t.fact}. מתחילים מזה.` };
    if (n < 1.15) return { big: `${t.one} ${t.fem ? 'שלמה' : 'שלם'}`, line: `${total} ${t.fact}.` };
    return { big: `${fmt(round(n, 1), 1)} ${t.many}`, line: `${total} ${t.fact}.` };
  }

  /* ================= סיכום והיסטוריה ================= */
  function renderSummary(): void {
    const el = $('v-summary');
    const rec = history.find(r => r.id === summaryId) || history[0];
    const head = subBar('סיכום אימון', 'history');
    if (!rec) {
      el.innerHTML = head + `<div class="empty"><p>עדיין אין אימון שהסתיים.</p><button class="btn gold" data-act="go" data-v="workouts">לאימונים</button></div>`;
      return;
    }
    summaryId = rec.id;
    const s = recStats(rec);
    const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
    const title = pct >= 90 ? 'אימון מושלם, אלוף!' : pct >= 60 ? 'עבודה חזקה!' : 'כל אימון נחשב!';
    const pool = HYPE[pct >= 90 ? 'top' : pct >= 60 ? 'mid' : 'low'];
    const hype = pool[seedOf(rec.id) % pool.length];
    const cmp = liftComparison(s.vol);
    const R = 84, C = 2 * Math.PI * R;
    const tiles = [
      { i: 'barbell', v: fmt(Math.round(wOut(s.vol))), l: `משקל כולל (${WU()})` },
      { i: 'rep', v: fmt(s.reps), l: 'סה״כ חזרות' },
      { i: 'list', v: `${s.done}/${s.total}`, l: 'סה״כ סטים' },
      { i: 'clock', v: dur(rec.end - rec.start), l: 'זמן' },
      { i: 'flag', v: fmtTs(rec.end, { hour: '2-digit', minute: '2-digit' }), l: 'סיום' },
      { i: 'skip', v: fmt(s.skip), l: 'דולג' },
    ];
    el.innerHTML = head + `
      <div class="sum-hd"><span class="tr">${icon('trophy')}</span><h1>${title}</h1><p class="hype">${hype}</p><p class="muted">${esc(rec.splitName)} · ${fmtTs(rec.end, { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
      <div class="ringw"><svg viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0D595"/><stop offset="1" stop-color="#A8823A"/></linearGradient></defs>
        <circle class="bgc" cx="100" cy="100" r="${R}"/><circle class="fgc" id="ringFg" cx="100" cy="100" r="${R}" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
        <div class="ctr"><small>זמן כולל</small><b>${dur(rec.end - rec.start)}</b><span><bdi dir="ltr">${pct}%</bdi> הושלם</span></div></div>
      <section class="cmp"><span class="cic">${icon('barbell')}</span><div><small>${s.vol > 0 ? 'הרמת היום משקל של' : 'משקל כולל'}</small><b>${cmp.big}</b><p>${cmp.line}</p></div></section>
      <div class="tiles">${tiles.map(t => `<div class="tile">${icon(t.i)}<b>${t.v}</b><small>${t.l}</small></div>`).join('')}</div>
      <button class="det-btn" data-act="details" aria-expanded="false"><span>הצג פרטים</span>${icon('chev')}</button>
      <div class="det" id="det">${rec.ex.map(e => `<article><h3>${esc(e.name)}</h3><table>${e.sets.map((x, i) =>
        `<tr><td>סט ${pad(i + 1)}</td><td>${x.st === 'done' ? `${fw(x.kg)} ${WU()}` : '—'}</td><td>${x.st === 'done' ? `${x.reps} חזרות` : '—'}</td><td class="${x.st === 'done' ? 'd-ok' : 'd-sk'}">${x.st === 'done' ? 'בוצע' : 'דולג'}</td></tr>`).join('')}</table>${e.note ? `<p class="dn">הערה: ${esc(e.note)}</p>` : ''}</article>`).join('')}</div>
      <div class="sum-act"><button class="btn gold" data-act="go" data-v="home">למסך הראשי</button><button class="btn" data-act="go" data-v="history">כל האימונים</button></div>
      <button class="link-danger" data-act="delRecord" data-id="${rec.id}">${icon('trash')}מחיקת האימון מההיסטוריה</button>`;
    requestAnimationFrame(() => requestAnimationFrame(() => { const f = document.getElementById('ringFg'); if (f) f.style.strokeDashoffset = String(C * (1 - pct / 100)); }));
  }

  function renderHistory(): void {
    wMode = 'history';
    const el = $('v-workouts');
    const head = wHead();
    if (!history.length) {
      el.innerHTML = head + `<div class="empty"><p>עדיין לא סיימת אימון. אחרי האימון הראשון הוא יופיע כאן, כולל נפח, סטים והתקדמות.</p><button class="btn gold" data-act="go" data-v="workouts">לאימונים</button></div>`;
      return;
    }
    const last = history.slice(0, 12).reverse();
    const vols = last.map(r => recStats(r).vol);
    const mx = Math.max(...vols, 1);
    const weekAgo = Date.now() - 7 * 864e5;
    const week = history.filter(r => r.end >= weekAgo);
    const weekVol = week.reduce((a, r) => a + recStats(r).vol, 0);
    el.innerHTML = head + `
      <div class="kpis big"><div><b>${week.length}</b><small>אימונים ב-7 ימים</small></div><div><b>${fmt(Math.round(wOut(weekVol)))}</b><small>נפח שבועי (${WU()})</small></div><div><b>${history.length}</b><small>סה״כ אימונים</small></div></div>
      <section class="panel"><h3 class="h3">נפח לפי אימון (${WU()})</h3>
        <div class="hbars">${last.map((r, i) => `<div class="hb"><span class="hbv">${fmt(Math.round(wOut(vols[i]) / 1000 * 10) / 10, 1)}K</span><i style="height:${Math.max(6, Math.round((vols[i] / mx) * 100))}%"></i><small>${fmtTs(r.end, { day: 'numeric', month: 'numeric' })}</small></div>`).join('')}</div>
      </section>
      <div class="hlist">${history.map(r => { const s = recStats(r); return `<button class="hrow" data-act="openRecord" data-id="${r.id}">
        <span class="hd">${fmtTs(r.end, { day: 'numeric', month: 'short' })}<small>${fmtTs(r.end, { weekday: 'short' })}</small></span>
        <span class="hn"><b>${esc(r.splitName)}</b><small>${dur(r.end - r.start)} · ${s.done}/${s.total} סטים</small></span>
        <span class="hv">${fmt(Math.round(wOut(s.vol)))}<small>${WU()}</small></span>${icon('chev')}</button>`; }).join('')}</div>`;
  }

  /* ================= ניהול אימונים ================= */
  function renderManage(): void {
    wMode = 'plan';
    const el = $('v-workouts');
    el.innerHTML = wHead() + `
      <p class="lead">כאן בונים את התוכנית: ימי אימון, סדר, תרגילים, סטים, טווחי חזרות וזמני מנוחה. השינויים נשמרים מיד.</p>
      ${ses ? `<p class="warn">${icon('timer')}יש אימון פעיל. אפשר לערוך תרגילים, אבל אי אפשר למחוק את היום הפעיל.</p>` : ''}
      <div class="mlist">${splits.map((s, i) => {
        const open = manageOpen === s.id;
        return `<article class="msp${open ? ' open' : ''}">
          <div class="msh">
            <button class="mst" data-act="toggleSplit" data-id="${s.id}" aria-expanded="${open}"><b class="lt">${LET[i]}</b><span><strong>${esc(s.name)}</strong><small>${s.exercises.length} תרגילים · ${s.exercises.reduce((a, e) => a + e.sets, 0)} סטים</small></span>${icon('chev')}</button>
            <div class="mtools">
              <button class="ib" data-act="moveSplit" data-id="${s.id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="הזזה למעלה">${icon('up')}</button>
              <button class="ib" data-act="moveSplit" data-id="${s.id}" data-d="1" ${i === splits.length - 1 ? 'disabled' : ''} aria-label="הזזה למטה">${icon('down')}</button>
              <button class="ib" data-act="renameSplit" data-id="${s.id}" aria-label="שינוי שם">${icon('edit')}</button>
              <button class="ib danger" data-act="delSplit" data-id="${s.id}" aria-label="מחיקת יום">${icon('trash')}</button>
            </div>
          </div>
          <div class="msb">
            ${s.exercises.length ? s.exercises.map((e, j) => `<div class="mex">
              <span class="mn"><b>${esc(e.name)}</b><small>${esc(e.muscle)} · <bdi dir="ltr">${e.sets}×${esc(e.reps)}</bdi> · מנוחה ${e.rest} שנ׳${e.note ? ' · יש הערה' : ''}</small></span>
              <div class="mtools">
                <button class="ib sm" data-act="moveEx" data-id="${e.id}" data-d="-1" ${j === 0 ? 'disabled' : ''} aria-label="הזזה למעלה">${icon('up')}</button>
                <button class="ib sm" data-act="moveEx" data-id="${e.id}" data-d="1" ${j === s.exercises.length - 1 ? 'disabled' : ''} aria-label="הזזה למטה">${icon('down')}</button>
                <button class="ib sm" data-act="exHist" data-ex="${e.id}" aria-label="היסטוריית תרגיל">${icon('chart')}</button>
                <button class="ib sm" data-act="editEx" data-id="${e.id}" aria-label="עריכת תרגיל">${icon('edit')}</button>
              </div></div>`).join('') : '<p class="muted pad">אין תרגילים עדיין.</p>'}
            <button class="addrow" data-act="newEx" data-id="${s.id}">${icon('plus')}הוספת תרגיל</button>
          </div>
        </article>`;
      }).join('')}</div>
      <button class="btn gold wide" data-act="newSplit">${icon('plus')}הוספת יום אימון</button>
      <section class="panel"><h3 class="h3">תבניות מוכנות</h3><p class="muted">החלפת כל התוכנית בלחיצה. ההיסטוריה והמשקלים שהזנת נשמרים.</p>
        <div class="presets"><button data-act="preset" data-p="default"><b>פיצול 4 ימים</b><small>חזה · גב · רגליים · כתפיים</small></button>
        <button data-act="preset" data-p="phase"><b>פאזת ידיים</b><small>ידיים · כתפיים · חזה · רגליים</small></button></div></section>`;
  }

  function splitNameSheet(id?: string): void {
    const s = id ? splitById(id) : undefined;
    openModal(`<form class="pnl" data-form="split" data-id="${id || ''}"><h2>${s ? 'שינוי שם יום אימון' : 'יום אימון חדש'}</h2>
      <label class="fld"><span>שם היום</span><input class="inp" name="name" maxlength="40" required placeholder="למשל: ידיים" value="${esc(s ? s.name : '')}" autofocus></label>
      <div class="btns"><button class="btn gold" type="submit">${s ? 'שמירה' : 'יצירה'}</button><button class="btn" type="button" data-act="closeModal">ביטול</button></div></form>`);
  }

  function exEditor(splitId: string, exId?: string): void {
    const f = exId ? findEx(exId) : null;
    const e: Exercise = f ? f.ex : { id: '', name: '', muscle: '', sets: 3, reps: '8–12', rest: 90, note: '' };
    const m = e.reps.match(/(\d+)\D+(\d+)/);
    const rMin = m ? m[1] : (parseInt(e.reps, 10) || ''), rMax = m ? m[2] : '';
    openModal(`<form class="pnl" data-form="ex" data-split="${splitId}" data-id="${e.id}"><h2>${f ? 'עריכת תרגיל' : 'תרגיל חדש'}</h2>
      <label class="fld"><span>שם התרגיל</span><input class="inp" name="name" maxlength="60" required value="${esc(e.name)}" placeholder="למשל: לחיצת חזה במוט" autofocus></label>
      <label class="fld"><span>שריר / קבוצה</span><input class="inp" name="muscle" maxlength="30" value="${esc(e.muscle)}" placeholder="למשל: חזה"></label>
      <div class="fld"><span>סטים</span><div class="stepper"><button type="button" data-act="step" data-t="sets" data-d="-1" aria-label="פחות">${icon('minus')}</button><input class="inp" name="sets" inputmode="numeric" value="${e.sets}"><button type="button" data-act="step" data-t="sets" data-d="1" aria-label="יותר">${icon('plus')}</button></div></div>
      <div class="fld"><span>טווח חזרות</span><div class="range"><input class="inp" name="rmin" inputmode="numeric" value="${rMin}" placeholder="מ-"><span>עד</span><input class="inp" name="rmax" inputmode="numeric" value="${rMax}" placeholder="עד"></div></div>
      <div class="fld"><span>מנוחה בין סטים (שניות)</span><div class="stepper"><button type="button" data-act="step" data-t="rest" data-d="-15" aria-label="פחות">${icon('minus')}</button><input class="inp" name="rest" inputmode="numeric" value="${e.rest}"><button type="button" data-act="step" data-t="rest" data-d="15" aria-label="יותר">${icon('plus')}</button></div>
        <div class="chips">${[45, 60, 90, 120, 150, 180].map(v => `<button type="button" class="chipb" data-act="restPreset" data-s="${v}">${v}</button>`).join('')}</div></div>
      <label class="fld"><span>הערה אישית</span><textarea class="inp ta" name="note" maxlength="300" placeholder="טכניקה, הגדרות מכונה, דגשים">${esc(e.note)}</textarea></label>
      <div class="btns"><button class="btn gold" type="submit">שמירה</button><button class="btn" type="button" data-act="closeModal">ביטול</button></div>
      ${f ? `<button type="button" class="link-danger" data-act="delEx" data-id="${e.id}">${icon('trash')}מחיקת התרגיל</button>` : ''}</form>`);
  }

  function resizeExercise(e: Exercise): void {
    logOf(e); saveLog();
    if (ses && ses.st[e.id]) { stOf(e); saveSes(); }
  }

  /* ================= מעקב משקל ================= */
  function weightTone(delta: number): string {
    if (Math.abs(delta) < 0.05) return 'neu';
    if (nutri.goal === 'cut') return delta < 0 ? 'pos' : 'neg';
    if (nutri.goal === 'bulk') return delta > 0 ? 'pos' : 'neg';
    return Math.abs(delta) <= 0.5 ? 'pos' : 'neg';
  }

  function renderWeight(): void {
    const el = $('v-weight');
    const sw = sortedWeights();
    const cur = sw[sw.length - 1], prev = sw[sw.length - 2], start = sw[0];
    const goalLine = weightGoal > 0 && cur
      ? `<div class="goalbar"><div><span>יעד: <b>${fw(weightGoal)} ${WU()}</b></span><span>נותרו ${fw(Math.abs(cur.kg - weightGoal))} ${WU()}</span></div>
         <div class="track"><div class="fill" style="width:${start && start.kg !== weightGoal ? Math.max(0, Math.min(100, Math.round(((start.kg - cur.kg) / (start.kg - weightGoal)) * 100))) : 100}%"></div></div></div>` : '';
    el.innerHTML = subBar('מעקב משקל', 'home', `<button class="ib" data-act="weightGoal" aria-label="הגדרת יעד משקל">${icon('flag')}</button>`) + `
      ${cur ? `<section class="whero">
        <small>משקל נוכחי · ${fmtDay(cur.date)}</small>
        <div class="wbig"><b>${fw(cur.kg)}</b><span>${WU()}</span></div>
        <div class="wdeltas">
          <div class="${prev ? weightTone(cur.kg - prev.kg) : 'neu'}"><small>מול השקילה הקודמת</small><b>${prev ? signed(wOut(cur.kg - prev.kg)) + ' ' + WU() : '—'}</b></div>
          <div class="${sw.length > 1 ? weightTone(cur.kg - start.kg) : 'neu'}"><small>מאז ההתחלה (${fmtDay(start.date, { day: 'numeric', month: 'short' })})</small><b>${sw.length > 1 ? signed(wOut(cur.kg - start.kg)) + ' ' + WU() : '—'}</b></div>
        </div>${goalLine}</section>` : `<section class="whero empty-w"><b>עוד אין שקילות</b><p class="muted">הוסף את השקילה הראשונה שלך כדי להתחיל לעקוב.</p></section>`}
      <section class="panel"><div class="ph-hd"><h3 class="h3">מגמה</h3><div class="seg sm" role="tablist">${([[30, '30 יום'], [90, '90 יום'], [0, 'הכל']] as [number, string][]).map(([v, l]) => `<button role="tab" data-act="wRange" data-r="${v}" aria-selected="${weightRange === v}">${l}</button>`).join('')}</div></div>
        <div class="fig" id="wFig">${sw.length < 2 ? '<p class="fig-empty">הוסף לפחות 2 שקילות כדי לראות גרף מגמה.</p>' : '<svg id="wSvg" role="img" aria-label="גרף מגמת משקל"></svg>'}</div></section>
      <form class="panel addw" data-form="weightAdd"><h3 class="h3">שקילה חדשה</h3>
        <div class="row3"><label class="fld"><span>משקל (${WU()})</span><input class="inp big" name="kg" inputmode="decimal" required placeholder="${cur ? fw(cur.kg) : '0'}"></label>
        <label class="fld"><span>תאריך</span><input class="inp" type="date" name="date" value="${todayStr()}" max="${todayStr()}" required></label></div>
        <label class="fld"><span>הערה (לא חובה)</span><input class="inp" name="note" maxlength="80" placeholder="למשל: בבוקר, אחרי שירותים"></label>
        <button class="btn gold wide" type="submit">${icon('plus')}הוספת שקילה</button></form>
      ${sw.length ? `<section class="panel"><h3 class="h3">היסטוריה</h3><div class="wlist">${sw.slice().reverse().map(w => {
        const i = sw.indexOf(w), p = sw[i - 1];
        return `<button class="wrow" data-act="editWeight" data-id="${w.id}"><span class="wd">${fmtDay(w.date)}${w.note ? `<small>${esc(w.note)}</small>` : ''}</span><span class="wk"><b>${fw(w.kg)}</b> ${WU()}</span><span class="wc ${p ? weightTone(w.kg - p.kg) : 'neu'}">${p ? signed(wOut(w.kg - p.kg)) : '—'}</span>${icon('edit')}</button>`;
      }).join('')}</div></section>` : ''}`;
    if (sw.length >= 2) {
      const svg = document.getElementById('wSvg') as unknown as SVGSVGElement;
      if (weightRO) weightRO.disconnect();
      weightRO = new ResizeObserver(() => drawWeight(svg));
      weightRO.observe($('wFig'));
      drawWeight(svg);
    }
  }

  function drawWeight(svg: SVGSVGElement): void {
    const box = document.getElementById('wFig'); if (!box || !svg) return;
    const W = box.clientWidth, H = box.clientHeight;
    if (W < 10 || H < 10) return;
    let pts = sortedWeights();
    if (weightRange) { const from = Date.now() - weightRange * 864e5; const f = pts.filter(p => parseDay(p.date).getTime() >= from); if (f.length >= 2) pts = f; }
    const xs = pts.map(p => parseDay(p.date).getTime() + (p.created % 864e5) / 1000);
    const ys = pts.map(p => wOut(p.kg));
    const wg = weightGoal > 0 ? wOut(weightGoal) : 0;
    let lo = Math.min(...ys), hi = Math.max(...ys);
    if (wg > 0 && wg > lo - 3 && wg < hi + 3) { lo = Math.min(lo, wg); hi = Math.max(hi, wg); }
    const padY = Math.max(0.5, (hi - lo) * 0.15); lo -= padY; hi += padY;
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const L = 40, Rm = 14, T = 16, B = 28;
    const sx = (x: number) => W - Rm - (x1 === x0 ? (W - L - Rm) / 2 : ((x - x0) / (x1 - x0)) * (W - L - Rm)); // RTL: הזמן זורם מימין לשמאל
    const sy = (y: number) => T + (1 - (y - lo) / (hi - lo)) * (H - T - B);
    const narrow = W < 520;
    const ticks = narrow ? 3 : 5;
    let g = '';
    for (let i = 0; i <= ticks; i++) {
      const v = lo + ((hi - lo) * i) / ticks, y = sy(v);
      g += `<line x1="${L}" x2="${W - Rm}" y1="${y}" y2="${y}" class="gl"/><text x="${L - 8}" y="${y + 4}" class="yl" text-anchor="end">${fmt(v, 1)}</text>`;
    }
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)},${sy(ys[i]).toFixed(1)}`).join('');
    const area = `${line}L${sx(xs[xs.length - 1]).toFixed(1)},${H - B}L${sx(xs[0]).toFixed(1)},${H - B}Z`;
    const goalY = wg > 0 && wg >= lo && wg <= hi ? `<line x1="${L}" x2="${W - Rm}" y1="${sy(wg)}" y2="${sy(wg)}" class="goal"/><text x="${L + 4}" y="${sy(wg) - 6}" class="gt">יעד</text>` : '';
    const labelIdx = narrow ? [0, pts.length - 1] : [0, Math.floor((pts.length - 1) / 2), pts.length - 1];
    const xl = Array.from(new Set(labelIdx)).map(i => `<text x="${sx(xs[i])}" y="${H - 8}" class="xl" text-anchor="middle">${fmtDay(pts[i].date, { day: 'numeric', month: 'short' })}</text>`).join('');
    const dots = pts.length <= 40 ? pts.map((p, i) => `<circle cx="${sx(xs[i])}" cy="${sy(ys[i])}" r="${i === pts.length - 1 ? 5 : 3}" class="${i === pts.length - 1 ? 'dl' : 'dt'}"/>`).join('') : '';
    const lx = sx(xs[xs.length - 1]), ly = sy(ys[ys.length - 1]);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><linearGradient id="wa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D4AF63" stop-opacity=".32"/><stop offset="1" stop-color="#D4AF63" stop-opacity="0"/></linearGradient></defs>
      ${g}${goalY}<path d="${area}" fill="url(#wa)"/><path d="${line}" class="ln"/>${dots}${xl}
      <text x="${lx}" y="${ly - 12}" class="last" text-anchor="${lx < 60 ? 'start' : 'middle'}">${fmt(ys[ys.length - 1], 1)}</text>`;
  }

  function weightSheet(id: string): void {
    const w = weights.find(x => x.id === id); if (!w) return;
    openModal(`<form class="pnl" data-form="weightEdit" data-id="${w.id}"><h2>עריכת שקילה</h2>
      <div class="row3"><label class="fld"><span>משקל (${WU()})</span><input class="inp big" name="kg" inputmode="decimal" required value="${round(wOut(w.kg), 1)}" autofocus></label>
      <label class="fld"><span>תאריך</span><input class="inp" type="date" name="date" value="${w.date}" max="${todayStr()}" required></label></div>
      <label class="fld"><span>הערה</span><input class="inp" name="note" maxlength="80" value="${esc(w.note)}"></label>
      <div class="btns"><button class="btn gold" type="submit">שמירה</button><button class="btn" type="button" data-act="closeModal">ביטול</button></div>
      <button type="button" class="link-danger" data-act="delWeight" data-id="${w.id}">${icon('trash')}מחיקת השקילה</button></form>`);
  }

  /* ================= תזונה ================= */
  const tagBadges = (tags: TagKey[]): string => tags.map(t => `<span class="tag t-${t}">${TAGS[t]}</span>`).join('');

  function renderNutrition(): void {
    checkNewDay();
    const el = $('v-nutrition');
    const auto = autoTargets(), t = targets();
    const eat = mealTotals(true), plan = mealTotals(false);
    const macro = (key: keyof Macros, label: string, unit: string, big = false) => {
      const tv = t[key] || 1, ev = eat[key], pv = plan[key];
      const left = t[key] - ev;
      return `<div class="mac${big ? ' big' : ''}"><div class="mh"><span>${label}</span><b>${fmt(Math.round(ev))}<small>/${fmt(Math.round(t[key]))} ${unit}</small></b></div>
        <div class="mtrack"><i class="pl" style="width:${Math.min(100, (pv / tv) * 100)}%"></i><i class="ea" style="width:${Math.min(100, (ev / tv) * 100)}%"></i></div>
        <small class="ml">${left >= 0 ? `נותרו ${fmt(Math.round(left))} ${unit}` : `חריגה של ${fmt(Math.round(-left))} ${unit}`} · מתוכנן ${fmt(Math.round(pv))}</small></div>`;
    };
    const g = GOALS[nutri.goal];
    el.innerHTML = brand() + `
      <div class="nhd"><h2>תזונה יומית</h2><span class="muted">${new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())}</span></div>
      <div class="seg" role="tablist" aria-label="מטרה">${(Object.keys(GOALS) as Goal[]).map(k => `<button role="tab" data-act="goal" data-g="${k}" aria-selected="${nutri.goal === k}">${GOALS[k].label}</button>`).join('')}</div>
      <p class="basis">${nutri.override ? `${icon('edit')}יעדים ידניים פעילים` : auto.kg ? `${icon('scale')}מחושב לפי <b>${fw(auto.kg)} ${WU()}</b> ${auto.fromLog ? '(השקילה האחרונה)' : ''} · ${g.desc}` : `${icon('scale')}כדי לחשב יעדים צריך משקל גוף: הוסף שקילה במעקב המשקל או הזן משקל כאן.`}</p>
      ${!auto.fromLog && !nutri.override ? `<label class="fld inline"><span>משקל לחישוב היעדים (${WU()})</span><input class="inp" data-in="fallbackKg" inputmode="decimal" placeholder="0" value="${nutri.fallbackKg ? round(wOut(nutri.fallbackKg), 1) : ''}"></label>` : ''}
      <div class="macs">${macro('p', 'חלבון', 'ג׳', true)}${macro('kcal', 'קלוריות', 'קק״ל')}${macro('c', 'פחמימות', 'ג׳')}${macro('f', 'שומנים', 'ג׳')}</div>
      <p class="legend"><i class="lg-ea"></i>נאכל היום <i class="lg-pl"></i>מתוכנן בתפריט</p>
      <div class="ovr">
        <button class="btn sm" data-act="toggleOverride" aria-expanded="${overrideOpen}">${icon('edit')}${nutri.override ? 'עריכת יעדים ידניים' : 'קביעת יעדים ידנית'}</button>
        ${nutri.override ? `<button class="btn sm" data-act="clearOverride">${icon('rep')}חזרה לחישוב אוטומטי</button>` : ''}
      </div>
      ${overrideOpen ? `<form class="panel" data-form="override"><h3 class="h3">יעדים יומיים ידניים</h3>
        <div class="grid4">${([['p', 'חלבון (ג׳)'], ['kcal', 'קלוריות'], ['c', 'פחמימות (ג׳)'], ['f', 'שומנים (ג׳)']] as [keyof Macros, string][]).map(([k, l]) => `<label class="fld"><span>${l}</span><input class="inp" name="${k}" inputmode="numeric" value="${Math.round(t[k])}"></label>`).join('')}</div>
        <button class="btn gold wide" type="submit">שמירת יעדים</button></form>` : ''}
      <p class="formula">החישוב: חלבון ${g.proteinPerKg} ג׳ לק״ג, קלוריות ${g.kcalPerKg} לק״ג, שומן ${g.fatPerKg} ג׳ לק״ג, והיתרה מפחמימות. זו הערכה כללית ולא ייעוץ תזונתי.</p>
      <div class="chips filt" role="toolbar" aria-label="סינון לפי תגית"><button class="chipb" data-act="tagFilter" data-t="" aria-pressed="${tagFilter === ''}">הכל</button>${TAG_ORDER.map(k => `<button class="chipb t-${k}" data-act="tagFilter" data-t="${k}" aria-pressed="${tagFilter === k}">${TAGS[k]}</button>`).join('')}</div>
      ${meals.every(m => !m.items.length) ? `<section class="panel menu-empty"><h3 class="h3">התפריט שלך ריק</h3><p class="muted">הוסף מזונות לכל ארוחה מהמאגר, או טען תפריט לדוגמה ושנה אותו לפי הטעם שלך.</p>
        <button class="btn gold wide" data-act="sampleMenu">${icon('fork')}טעינת תפריט לדוגמה</button></section>` : ''}
      <div class="meals">${meals.map(m => renderMeal(m)).join('')}</div>
      <div class="nfoot"><button class="btn" data-act="customFood">${icon('plus')}מזון חדש למאגר</button><button class="btn" data-act="resetDay">${icon('rep')}איפוס סימוני היום</button>
        ${meals.some(m => m.items.length) ? `<button class="btn" data-act="sampleMenu">${icon('fork')}תפריט לדוגמה</button><button class="btn" data-act="clearMenu">${icon('trash')}ניקוי התפריט</button>` : ''}</div>`;
  }

  function renderMeal(m: Meal): string {
    const tot = mealTotals(false, [m]);
    const eatenN = m.items.filter(i => i.eaten).length;
    const items = m.items.filter(it => { if (!tagFilter) return true; const f = foodById(it.foodId); return !!f && f.tags.includes(tagFilter); });
    return `<section class="meal"><div class="mealh"><div><h3>${esc(m.name)}</h3><small>${eatenN}/${m.items.length} נאכלו · ${fmt(Math.round(tot.kcal))} קק״ל · ${fmt(Math.round(tot.p))} ג׳ חלבון</small></div></div>
      ${items.length ? items.map(it => renderItem(m, it)).join('') : `<p class="muted pad">${m.items.length ? 'אין פריטים עם התגית הזו בארוחה.' : 'אין פריטים בארוחה.'}</p>`}
      <button class="addrow" data-act="addFood" data-meal="${m.id}">${icon('plus')}הוספת מזון</button></section>`;
  }

  function renderItem(m: Meal, it: MealItem): string {
    const f = foodById(it.foodId);
    if (!f) return `<div class="fi missing"><span>מזון שנמחק מהמאגר</span><button class="ib sm danger" data-act="delItem" data-meal="${m.id}" data-id="${it.id}" aria-label="הסרה">${icon('x')}</button></div>`;
    const x = macrosOf(f, it.amount);
    return `<div class="fi${it.eaten ? ' eaten' : ''}">
      <label class="ck"><input type="checkbox" data-in="eaten" data-meal="${m.id}" data-id="${it.id}" ${it.eaten ? 'checked' : ''}><span>${icon('check')}</span><em class="sr">נאכל</em></label>
      <div class="fb">
        <div class="fn"><b>${esc(f.name)}</b><div class="tags">${tagBadges(f.tags)}</div></div>
        <div class="fm"><span><b>${fmt(Math.round(x.kcal))}</b> קק״ל</span><span>ח׳ <b>${fmt(x.p, 1)}</b></span><span>פ׳ <b>${fmt(x.c, 1)}</b></span><span>ש׳ <b>${fmt(x.f, 1)}</b></span></div>
        <div class="fc">
          <div class="adj"><button data-act="amt" data-meal="${m.id}" data-id="${it.id}" data-d="1" aria-label="הגדלת כמות">${icon('plus')}</button><span>${amountLabel(f, it.amount)}</span><button data-act="amt" data-meal="${m.id}" data-id="${it.id}" data-d="-1" aria-label="הקטנת כמות">${icon('minus')}</button></div>
          <button class="swap" data-act="swap" data-meal="${m.id}" data-id="${it.id}">${icon('swap')}בחירה</button>
          <button class="ib sm" data-act="delItem" data-meal="${m.id}" data-id="${it.id}" aria-label="הסרת פריט">${icon('x')}</button>
        </div>
      </div></div>`;
  }

  /* --- חלון בחירה / החלפה --- */
  interface Chooser { mode: 'swap' | 'add'; mealId: string; itemId: string; cat: FoodCat | ''; tag: TagKey | ''; q: string; }
  let chooser: Chooser | null = null;

  function openChooser(mode: 'swap' | 'add', mealId: string, itemId = ''): void {
    let cat: FoodCat | '' = '';
    if (mode === 'swap') { const m = meals.find(x => x.id === mealId); const it = m && m.items.find(i => i.id === itemId); const f = it && foodById(it.foodId); cat = f ? f.cat : ''; }
    chooser = { mode, mealId, itemId, cat, tag: '', q: '' };
    renderChooser();
  }

  function chooserRef(): { kcal: number; name: string } | null {
    if (!chooser || chooser.mode !== 'swap') return null;
    const m = meals.find(x => x.id === chooser!.mealId); const it = m && m.items.find(i => i.id === chooser!.itemId);
    const f = it && foodById(it.foodId);
    return f && it ? { kcal: macrosOf(f, it.amount).kcal, name: f.name } : null;
  }

  function eqAmount(f: Food, kcal: number): number {
    const per = f.unit === 'g' ? f.kcal / 100 : f.kcal;
    if (per <= 0) return f.def;
    const raw = kcal / per;
    const a = Math.round(raw / f.step) * f.step;
    return Math.max(f.step, round(a, 2));
  }

  function renderChooser(): void {
    if (!chooser) return;
    const ref = chooserRef();
    openModal(`<div class="pnl chooser"><h2>${chooser.mode === 'swap' ? 'בחירת חלופה' : 'הוספת מזון'}</h2>
      ${ref ? `<p class="muted">מחליף את <b>${esc(ref.name)}</b> · הכמויות מחושבות לפי ערך קלורי דומה (${fmt(Math.round(ref.kcal))} קק״ל)</p>` : '<p class="muted">בחר מזון מהמאגר או צור מזון משלך.</p>'}
      <input class="inp" type="search" data-in="chQ" placeholder="חיפוש מזון…" value="${esc(chooser.q)}">
      <div class="chips filt"><button class="chipb" data-act="chCat" data-c="" aria-pressed="${chooser.cat === ''}">כל הקטגוריות</button>${CAT_ORDER.map(c => `<button class="chipb" data-act="chCat" data-c="${c}" aria-pressed="${chooser!.cat === c}">${CATS[c]}</button>`).join('')}</div>
      <div class="chips filt">${TAG_ORDER.map(k => `<button class="chipb t-${k}" data-act="chTag" data-t="${k}" aria-pressed="${chooser!.tag === k}">${TAGS[k]}</button>`).join('')}</div>
      <div class="chlist" id="chList"></div>
      <div class="btns"><button class="btn" data-act="customFood">${icon('plus')}מזון חדש</button><button class="btn" data-act="closeModal">סגירה</button></div></div>`,
      () => { chooser = null; });
    renderChooserList();
  }

  function renderChooserList(): void {
    const box = document.getElementById('chList'); if (!box || !chooser) return;
    const ref = chooserRef();
    const q = chooser.q.trim();
    const list = allFoods().filter(f => (!!q || !chooser!.cat || f.cat === chooser!.cat) && (!chooser!.tag || f.tags.includes(chooser!.tag as TagKey)) && (!q || f.name.includes(q)));
    if (!list.length) { box.innerHTML = '<p class="muted pad">לא נמצאו מזונות. נסה חיפוש אחר או צור מזון חדש.</p>'; return; }
    const groups = CAT_ORDER.map(c => ({ c, items: list.filter(f => f.cat === c) })).filter(g => g.items.length);
    box.innerHTML = groups.map(g => `<h4>${CATS[g.c]}</h4>` + g.items.map(f => {
      const a = ref ? eqAmount(f, ref.kcal) : f.def;
      const x = macrosOf(f, a);
      return `<div class="cf"><button class="cfm" data-act="pickFood" data-f="${f.id}" data-a="${a}">
        <span class="cfn"><b>${esc(f.name)}${f.custom ? ' <small class="mine">שלי</small>' : ''}</b><span class="tags">${tagBadges(f.tags)}</span>
        <small>${amountLabel(f, a)} · ${fmt(Math.round(x.kcal))} קק״ל · ח׳ ${fmt(x.p, 1)} · פ׳ ${fmt(x.c, 1)} · ש׳ ${fmt(x.f, 1)}</small></span>
        <span class="pick">בחר</span></button>
        ${f.custom ? `<div class="cfx"><button class="ib sm" data-act="editFood" data-f="${f.id}" aria-label="עריכת מזון">${icon('edit')}</button><button class="ib sm danger" data-act="delFood" data-f="${f.id}" aria-label="מחיקת מזון">${icon('trash')}</button></div>` : ''}</div>`;
    }).join('')).join('');
  }

  function customFoodForm(id = ''): void {
    const keep = chooser ? clone(chooser) : null;
    const f = id ? customFoods.find(x => x.id === id) : undefined;
    const v: Food = f || { id: '', name: '', cat: (chooser && chooser.cat) || 'protein', unit: 'g', unitName: '', step: 10, def: 100, kcal: 0, p: 0, c: 0, f: 0, tags: [], custom: true };
    openModal(`<form class="pnl" data-form="food" data-id="${v.id}"><h2>${f ? 'עריכת מזון' : 'מזון חדש'}</h2>
      <label class="fld"><span>שם המזון</span><input class="inp" name="name" required maxlength="50" value="${esc(v.name)}" placeholder="למשל: שניצל עוף אפוי" autofocus></label>
      <div class="row3"><label class="fld"><span>קטגוריה</span><select class="inp" name="cat">${CAT_ORDER.map(c => `<option value="${c}" ${v.cat === c ? 'selected' : ''}>${CATS[c]}</option>`).join('')}</select></label>
      <label class="fld"><span>יחידת מידה</span><select class="inp" name="unit"><option value="g" ${v.unit === 'g' ? 'selected' : ''}>גרם (ערכים ל-100 ג׳)</option><option value="u" ${v.unit === 'u' ? 'selected' : ''}>יחידה (ערכים ליחידה)</option></select></label></div>
      <div class="row3"><label class="fld"><span>שם היחידה (ליחידות)</span><input class="inp" name="unitName" maxlength="15" value="${esc(v.unitName || '')}" placeholder="כף, פרוסה, חטיף"></label>
      <label class="fld"><span>כמות ברירת מחדל</span><input class="inp" name="def" inputmode="decimal" value="${v.def}"></label></div>
      <div class="grid4">${([['kcal', 'קלוריות'], ['p', 'חלבון (ג׳)'], ['c', 'פחמימות (ג׳)'], ['f', 'שומנים (ג׳)']] as [string, string][]).map(([k, l]) => `<label class="fld"><span>${l}</span><input class="inp" name="${k}" inputmode="decimal" value="${(v as unknown as Record<string, number>)[k]}"></label>`).join('')}</div>
      <div class="fld"><span>תגיות</span><div class="chips">${TAG_ORDER.map(k => `<label class="tagck t-${k}"><input type="checkbox" name="tag" value="${k}" ${v.tags.includes(k) ? 'checked' : ''}><span>${TAGS[k]}</span></label>`).join('')}</div></div>
      <div class="btns"><button class="btn gold" type="submit">שמירה</button><button class="btn" type="button" data-act="backToChooser">ביטול</button></div></form>`);
    pendingChooser = keep;
  }
  let pendingChooser: Chooser | null = null;
  function backToChooser(): void {
    const c = pendingChooser; pendingChooser = null;
    if (c) { chooser = c; renderChooser(); }
    else { chooser = null; closeModal(); if (current === 'nutrition') renderNutrition(); }
  }

  /* ================= צעדים ================= */
  let stepsDay = todayStr();
  const isNative = (): boolean => !!(window as unknown as { ReactNativeWebView?: unknown }).ReactNativeWebView;
  const postNative = (msg: object): void => {
    const rn = (window as unknown as { ReactNativeWebView?: { postMessage: (s: string) => void } }).ReactNativeWebView;
    if (rn) rn.postMessage(JSON.stringify(msg));
  };
  const fmtK = (v: number): string => v >= 1000 ? `${fmt(round(v / 1000, 1), 1)}K` : fmt(v);
  function renderSteps(): void {
    const el = $('v-steps');
    const today = todayStr();
    if (stepsDay > today) stepsDay = today;
    const n = stepsOn(stepsDay), goal = profile.stepGoal || 10000;
    const m = stepMetrics(n);
    const pct = Math.round((n / goal) * 100);
    const R = 84, C = 2 * Math.PI * R;
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
    const vals = days.map(stepsOn);
    const mx = Math.max(goal * 1.1, ...vals, 1);
    const wkTotal = vals.reduce((a, b) => a + b, 0);
    const logged = vals.filter(v => v > 0).length;
    const avg = logged ? Math.round(wkTotal / logged) : 0;
    const hit = vals.filter(v => v >= goal).length;
    const isToday = stepsDay === today;
    el.innerHTML = brand() + `
      <div class="nhd"><h2>צעדים</h2><span class="muted">${isToday ? 'היום' : fmtDay(stepsDay, { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
      <section class="shero">
        <button class="ringw ring-btn" data-act="editSteps" aria-label="עדכון מספר הצעדים">
          <svg viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="rgs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0D595"/><stop offset="1" stop-color="#A8823A"/></linearGradient></defs>
          <circle class="bgc" cx="100" cy="100" r="${R}"/><circle class="fgc" id="stepRing" style="stroke:url(#rgs)" cx="100" cy="100" r="${R}" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
          <span class="ctr"><small>${isToday ? 'צעדים היום' : 'צעדים'}</small><b>${fmt(n)}</b><span><bdi dir="ltr">${pct}%</bdi> מהיעד</span></span>
        </button>
        <div class="goalrow">
          <span class="srem${n >= goal ? ' ok' : ''}">${n >= goal ? 'עמדת ביעד היומי' : `נותרו ${fmt(goal - n)} צעדים`}</span>
          <button class="goalchip" data-act="editStepGoal" aria-label="שינוי היעד היומי">יעד ${fmt(goal)}${icon('edit')}</button>
        </div>
        <div class="tiles two">
          <div class="tile">${icon('pin')}<b>${fmt(dOut(m.km), 2)}</b><small>מרחק (${DU()})</small></div>
          <div class="tile">${icon('flame')}<b>${fmt(Math.round(m.kcal))}</b><small>קלוריות פעילות</small></div>
        </div>
      </section>

      <section class="panel"><div class="ph-hd"><h3 class="h3">השבוע</h3><span class="muted">יעד ${fmt(goal)}</span></div>
        <div class="wbars">${days.map((d, i) => { const v = vals[i]; return `<button class="wb${d === stepsDay ? ' sel' : ''}${v >= goal ? ' hit' : ''}" data-act="stepsDay" data-d="${d}" aria-label="${fmtDay(d, { weekday: 'long', day: 'numeric', month: 'long' })}: ${fmt(v)} צעדים">
          <span class="wv">${v ? fmtK(v) : '0'}</span><span class="wt"><i style="height:${(v / mx) * 100}%"></i><em style="bottom:${(goal / mx) * 100}%"></em></span>
          <small>${d === today ? 'היום' : fmtDay(d, { weekday: 'narrow' })}</small></button>`; }).join('')}</div>
        <div class="kpis"><div><b>${fmt(wkTotal)}</b><small>סה״כ שבועי</small></div><div><b>${fmt(avg)}</b><small>ממוצע ליום</small></div><div><b>${hit}/7</b><small>ימים ביעד</small></div></div>
      </section>`;
    requestAnimationFrame(() => requestAnimationFrame(() => { const f = document.getElementById('stepRing'); if (f) f.style.strokeDashoffset = String(C * (1 - Math.min(1, n / goal))); }));
  }

  function stepsSheet(): void {
    const n = stepsOn(stepsDay);
    const label = stepsDay === todayStr() ? 'היום' : fmtDay(stepsDay, { weekday: 'long', day: 'numeric', month: 'long' });
    openModal(`<form class="pnl" data-form="steps"><h2>צעדים · ${label}</h2>
      <input class="inp big ltr center" name="n" inputmode="numeric" autocomplete="off" value="${n || ''}" placeholder="0" aria-label="מספר צעדים" autofocus>
      <div class="qadj">${[-1000, -100, 100, 500, 1000, 2500].map(d => `<button type="button" class="chipb" data-act="stepAdj" data-d="${d}"><bdi dir="ltr">${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}</bdi></button>`).join('')}</div>
      <div class="btns"><button class="btn gold" type="submit">שמירה</button><button class="btn" type="button" data-act="closeModal">ביטול</button></div></form>`);
  }

  function stepGoalSheet(): void {
    const g = profile.stepGoal || 10000;
    openModal(`<form class="pnl" data-form="stepGoal"><h2>יעד צעדים יומי</h2>
      <input class="inp big ltr center" name="goal" inputmode="numeric" autocomplete="off" value="${g}" aria-label="יעד צעדים" autofocus>
      <div class="qadj">${[6000, 8000, 10000, 12000, 15000].map(v => `<button type="button" class="chipb" data-act="goalPreset" data-v="${v}" aria-pressed="${v === g}">${fmt(v)}</button>`).join('')}</div>
      <div class="btns"><button class="btn gold" type="submit">שמירה</button><button class="btn" type="button" data-act="closeModal">ביטול</button></div></form>`);
  }

  function receiveSteps(days: { date: string; steps: number }[], src: StepSource): number {
    let c = 0;
    days.forEach(d => {
      if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(String(d.date))) return;
      const v = Math.round(Number(d.steps));
      if (!isFinite(v) || v < 0 || v > 150000) return;
      setSteps(d.date, v, src); c++;
    });
    if (c) { saveSteps(); if (src === 'health') { profile.lastHealthSync = Date.now(); saveProfile(); } if (current === 'steps' || current === 'home') rerender(); }
    return c;
  }

  /* --- עדכון צעדים מכתובת ה-URL (קיצור דרך של iOS) ---
     נתמכים: ?steps=8432&date=2026-12-05  וגם  #steps-8432  /  #steps-8432-2026-12-05 */
  const PENDING_STEPS = 'gym.pendingSteps';
  function readStepsFromUrl(): { n: number; date: string } | null {
    let n: number | null = null, date = todayStr();
    try {
      const q = new URLSearchParams(location.search);
      if (q.has('steps')) {
        n = Math.round(parseFloat(String(q.get('steps')).replace(/[,\s]/g, '')));
        const qd = q.get('date'); if (qd) date = qd;
        q.delete('steps'); q.delete('date');
        const rest = q.toString();
        window.history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
      }
    } catch { /* מסגרת מוגבלת */ }
    const h = location.hash.match(/^#steps-(\d{1,6})(?:-(\d{4}-\d{2}-\d{2}))?$/);
    if (h) {
      n = parseInt(h[1], 10); if (h[2]) date = h[2];
      try { window.history.replaceState(null, '', location.pathname + location.search + '#steps'); } catch { location.hash = 'steps'; }
    }
    if (n === null || !isFinite(n) || n < 0 || n > 150000) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayStr()) date = todayStr();
    return { n, date };
  }
  /** מחזיר true אם עודכנו צעדים */
  function consumeStepsFromUrl(): boolean {
    const fromUrl = readStepsFromUrl();
    if (!authSes) { if (fromUrl) save(PENDING_STEPS, fromUrl); return false; }
    const pending = load<{ n: number; date: string } | null>(PENDING_STEPS, null);
    if (pending) { try { localStorage.removeItem(PENDING_STEPS); } catch { /* ignore */ } }
    const v = fromUrl || pending;
    if (!v) return false;
    setSteps(v.date, v.n, 'shortcut'); saveSteps(); stepsDay = v.date;
    return true;
  }

  /* ================= התחברות ================= */
  let authMode: 'login' | 'signup' = load<string>('gym.auth.next', '') === 'signup' || !accounts.some(a => a.provider === 'email') ? 'signup' : 'login';
  try { localStorage.removeItem('gym.auth.next'); } catch { /* ignore */ }
  let authBusy = false;

  function renderAuth(): void {
    const signup = authMode === 'signup';
    const guestData = hasData('guest');
    $('v-auth').innerHTML = `<div class="auth">
      <header class="brand"><div class="row"><i class="ln"></i><b class="logo" aria-label="GYM"><span>G</span><span>Y</span><span>M</span></b><i class="ln"></i></div><small>כוח · משמעת · התקדמות</small></header>
      <h1 class="auth-t">${signup ? 'יצירת חשבון' : 'ברוך שובך'}</h1>
      <p class="auth-s">${signup ? 'כמה פרטים, ומתחילים להתאמן.' : 'התחבר כדי להמשיך מאיפה שעצרת.'}</p>
      <div class="seg" role="tablist" aria-label="כניסה או הרשמה"><button role="tab" data-act="authMode" data-m="login" aria-selected="${!signup}">כניסה</button><button role="tab" data-act="authMode" data-m="signup" aria-selected="${signup}">הרשמה</button></div>
      <form class="authf" data-form="auth" novalidate>
        ${signup ? `<label class="fld"><span>שם</span><input class="inp" name="name" maxlength="30" autocomplete="given-name" placeholder="איך לקרוא לך?"></label>` : ''}
        <label class="fld"><span>אימייל</span><input class="inp ltr" type="email" name="email" autocomplete="email" inputmode="email" placeholder="name@example.com"></label>
        <label class="fld"><span>סיסמה</span><div class="pw"><input class="inp ltr" type="password" name="password" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${signup ? 'לפחות 6 תווים' : '••••••'}"><button type="button" class="ib sm" data-act="togglePw" aria-label="הצגת הסיסמה">${icon('eye')}</button></div></label>
        ${signup && guestData ? `<label class="cbx"><input type="checkbox" name="move" checked><span>${icon('check')}</span><em>העברת הנתונים שכבר נשמרו במכשיר (מצב אורח) לחשבון החדש</em></label>` : ''}
        <p class="aerr" id="authErr" role="alert"></p>
        <button class="btn gold wide" type="submit" id="authBtn">${signup ? 'יצירת חשבון' : 'כניסה'}</button>
      </form>
      <div class="or"><span>או</span></div>
      <div class="ssos">
        <button class="sso light" data-act="sso" data-p="apple">${icon('key')}המשך עם Apple</button>
        <button class="sso" data-act="sso" data-p="google">${icon('user')}המשך עם Google</button>
      </div>
      <button class="btn wide ghost" data-act="guest">${icon('bolt')}המשך כאורח · כניסה מהירה</button>
      <p class="fine">החשבון והנתונים נשמרים במכשיר הזה.${accounts.length ? ` חשבונות במכשיר: ${accounts.length}.` : ''}</p>
    </div>`;
  }

  const b64e = (u: Uint8Array): string => btoa(String.fromCharCode(...Array.from(u)));
  const b64d = (s: string): Uint8Array => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
  async function hashPw(pw: string, saltB64?: string): Promise<{ salt: string; hash: string }> {
    const salt = saltB64 ? b64d(saltB64) : crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw) as unknown as BufferSource, 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations: 150000, hash: 'SHA-256' }, key, 256);
    return { salt: b64e(salt), hash: b64e(new Uint8Array(bits)) };
  }

  function startSession(id: string): void {
    save(AUTH_SES, { id, at: Date.now() } as AuthSession);
    try { window.history.replaceState(null, '', '#home'); } catch { /* מסגרת מוגבלת */ }
    location.reload();
  }

  async function doAuth(fd: FormData): Promise<void> {
    if (authBusy) return;
    const errEl = document.getElementById('authErr'), btn = document.getElementById('authBtn');
    const fail = (m: string) => { if (errEl) errEl.textContent = m; };
    const email = String(fd.get('email') || '').trim().toLowerCase();
    const pw = String(fd.get('password') || '');
    const signup = authMode === 'signup';
    const name = String(fd.get('name') || '').trim();
    if (signup && !name) return fail('נא להזין שם.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail('כתובת האימייל לא תקינה.');
    if (pw.length < 6) return fail('הסיסמה צריכה לכלול לפחות 6 תווים.');
    if (!window.crypto || !crypto.subtle) return fail('הדפדפן לא תומך בהצפנת סיסמאות. אפשר להמשיך כאורח.');
    authBusy = true; if (btn) btn.textContent = 'רגע…';
    try {
      if (signup) {
        if (accounts.some(a => a.provider === 'email' && a.email === email)) { fail('כבר קיים חשבון עם האימייל הזה. עבור ללשונית "כניסה".'); return; }
        const h = await hashPw(pw);
        const acc: Account = { id: uid('u'), email, name, provider: 'email', salt: h.salt, hash: h.hash, created: Date.now() };
        accounts.push(acc); save(AUTH_ACC, accounts);
        if (fd.get('move') && hasData('guest')) copyData('guest', acc.id);
        const pk = nsOf(acc.id) + 'profile';
        save(pk, Object.assign(load<Partial<Profile>>(pk, {}), { name }));
        startSession(acc.id);
      } else {
        const acc = accounts.find(a => a.provider === 'email' && a.email === email);
        if (!acc || !acc.salt) { fail('לא נמצא חשבון עם האימייל הזה במכשיר. אפשר להירשם.'); return; }
        const h = await hashPw(pw, acc.salt);
        if (h.hash !== acc.hash) { fail('הסיסמה שגויה.'); return; }
        startSession(acc.id);
      }
    } catch {
      fail('משהו השתבש. נסה שוב.');
    } finally {
      authBusy = false; if (btn) btn.textContent = signup ? 'יצירת חשבון' : 'כניסה';
    }
  }

  function externalLogin(p: { provider?: string; sub?: string; email?: string | null; name?: string | null }): boolean {
    if (!p || !p.sub || (p.provider !== 'apple' && p.provider !== 'google')) return false;
    const id = `${p.provider}_${String(p.sub).replace(/[^\w.-]/g, '').slice(0, 64)}`;
    let acc = accounts.find(a => a.id === id);
    if (!acc) {
      acc = { id, email: String(p.email || ''), name: String(p.name || ''), provider: p.provider, created: Date.now() };
      accounts.push(acc);
      if (p.name) save(nsOf(id) + 'profile', { name: String(p.name).slice(0, 30) });
    } else if (p.email && !acc.email) acc.email = String(p.email);
    save(AUTH_ACC, accounts);
    startSession(id);
    return true;
  }

  /* ================= הגדרות ופרופיל ================= */
  function weightSpark(list: WeightEntry[]): string {
    if (list.length < 2) return '';
    const ys = list.map(w => w.kg);
    const lo = Math.min(...ys), hi = Math.max(...ys), span = Math.max(hi - lo, 0.5);
    const W = 300, H = 64, P = 6;
    // RTL: השקילה החדשה בצד שמאל
    const pts = list.map((w, i) => `${(W - P - (i / (list.length - 1)) * (W - 2 * P)).toFixed(1)},${(P + (1 - (w.kg - lo) / span) * (H - 2 * P)).toFixed(1)}`);
    const last = pts[pts.length - 1].split(',');
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      <polyline points="${pts.join(' ')}" fill="none" stroke="#D4AF63" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${last[0]}" cy="${last[1]}" r="4" fill="#F0D595"/></svg>`;
  }

  function renderProfile(): void {
    const acc = authSes ? accounts.find(a => a.id === authSes!.id) : undefined;
    const provLabel: Record<AuthProviderName, string> = { email: 'אימייל', google: 'Google', apple: 'Apple' };
    const shown = profile.name || (acc ? acc.name || acc.email : '') || 'אורח';
    const sw = sortedWeights();
    const cur = sw[sw.length - 1], prev = sw[sw.length - 2];
    const delta = cur && prev ? cur.kg - prev.kg : 0;
    const t = autoTargets();
    const recent = sw.slice(-12);
    $('v-profile').innerHTML = subBar('פרופיל והגדרות', 'home') + `
      <section class="phead">
        ${avatarBtn(shown)}
        <div class="pn"><h2>${esc(shown)}<button class="ib sm" data-act="editName" aria-label="שינוי שם">${icon('edit')}</button></h2>
          <small>${GOALS[nutri.goal].label}${cur ? ` · ${fmt(cur.kg, 1)} ק״ג` : ''}</small></div>
      </section>

      <section class="panel bw">
        <h3 class="sh3">${icon('scale')}מעקב משקל גוף</h3>
        <div class="bw-sum">
          <div><small>משקל נוכחי</small><b>${cur ? fmt(cur.kg, 1) : '0'}<i>ק״ג</i></b></div>
          <div><small>שינוי מהשקילה הקודמת</small><b class="${prev ? weightTone(delta) : 'neu'}">${prev ? signed(delta) : '0'}<i>ק״ג</i></b></div>
        </div>
        ${weightSpark(recent)}
        <form class="bw-form" data-form="weightAdd">
          <label class="fld"><span>משקל (ק״ג)</span><input class="inp big" name="kg" inputmode="decimal" required placeholder="0"></label>
          <label class="fld"><span>תאריך</span><input class="inp" type="date" name="date" value="${todayStr()}" max="${todayStr()}" required></label>
          <button class="btn gold wide" type="submit">${icon('check')}שמור שקילה</button>
        </form>
        <p class="link-note">${icon('fork')}${t.kg ? `יעד החלבון היומי מתעדכן לפי המשקל האחרון: <b>${fmt(t.p)} ג׳</b>` : 'אחרי השקילה הראשונה יחושב יעד החלבון היומי שלך'}</p>
        ${sw.length ? `<div class="bw-list">${sw.slice().reverse().slice(0, 8).map(w => {
          const idx = sw.indexOf(w), p = sw[idx - 1];
          return `<div class="bw-row"><span class="d">${fmtDay(w.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            <b>${fmt(w.kg, 1)} <i>ק״ג</i></b><span class="c ${p ? weightTone(w.kg - p.kg) : 'neu'}">${p ? signed(w.kg - p.kg) : '—'}</span>
            <button class="ib sm" data-act="delWeightRow" data-id="${w.id}" aria-label="מחיקת השקילה מ-${fmtDay(w.date)}">${icon('trash')}</button></div>`;
        }).join('')}</div>
        ${sw.length > 8 ? `<button class="btn sm wide-sm" data-act="go" data-v="weight">${icon('chart')}כל השקילות והגרף</button>` : ''}` : ''}
      </section>

      <section class="panel">
        <h3 class="sh3">${icon('flag')}מטרה</h3>
        <div class="seg">${(Object.keys(GOALS) as Goal[]).map(k => `<button type="button" data-act="goal" data-g="${k}" aria-selected="${nutri.goal === k}">${GOALS[k].label}</button>`).join('')}</div>
        <p class="muted goal-desc">${GOALS[nutri.goal].desc}</p>
      </section>

      <section class="panel">
        <h3 class="sh3">${icon('key')}חשבון</h3>
        <div class="acct-st"><span class="dot${acc ? ' on' : ''}"></span><div><b>${acc ? esc(acc.name || acc.email || shown) : 'אורח'}</b>
          <small>${acc ? `מחובר עם ${provLabel[acc.provider]}${acc.email ? ' · ' + esc(acc.email) : ''}` : 'לא מחובר לחשבון'}</small></div></div>
        ${acc ? `<div class="btns"><button class="btn" data-act="logout">${icon('logout')}התנתקות</button></div>`
        : `<div class="stack">
          <button class="btn gold wide" data-act="guestToAccount">${icon('user')}כניסה או הרשמה עם אימייל</button>
          <button class="sso light" data-act="sso" data-p="apple">${icon('key')}המשך עם Apple</button>
          <button class="sso" data-act="sso" data-p="google">${icon('user')}המשך עם Google</button></div>`}
      </section>

      <button class="btn wide reset-btn" data-act="resetAll">${icon('trash')}איפוס נתונים</button>
      ${acc ? `<button class="link-danger" data-act="deleteAccount">מחיקת החשבון</button>` : ''}`;
  }





  /* ================= פעולות (event delegation) ================= */
  const rerender = () => RENDER[current]();

  const ACT: Record<string, (el: HTMLElement) => void> = {
    go: el => show(ds(el, 'v'), true),
    closeModal: () => { closeModal(); if (current === 'nutrition') renderNutrition(); },
    editName: () => nameSheet(),
    photo: () => photoSheet(),
    pickPhoto: () => { if ($('modal').classList.contains('on')) closeModal(); pickPhoto(); },
    removePhoto: () => { if ($('modal').classList.contains('on')) closeModal(); if (setPhoto(null)) toast('התמונה הוסרה'); },

    split: el => {
      const id = ds(el, 'id');
      if (ses && id !== ses.splitId) { toast('סיים את האימון הנוכחי לפני מעבר ליום אחר'); return; }
      activeSplit = id; save(K.active, id); openEx = ''; renderWorkouts();
    },
    toggleEx: el => { const id = ds(el, 'ex'); openEx = openEx === id ? '' : id; renderExList(); },
    mark: el => markSet(ds(el, 'ex'), +ds(el, 'i'), ds(el, 'm') as 'done' | 'skip'),
    addSet: el => { const f = findEx(ds(el, 'ex')); if (!f) return; f.ex.sets = Math.min(12, f.ex.sets + 1); saveSplits(); resizeExercise(f.ex); renderWorkouts(); },
    delSet: el => { const f = findEx(ds(el, 'ex')); if (!f || f.ex.sets < 2) return; f.ex.sets--; saveSplits(); resizeExercise(f.ex); renderWorkouts(); },
    note: el => {
      const id = ds(el, 'ex'); const f = findEx(id);
      if (noteOpen.has(id) && f && !f.ex.note) noteOpen.delete(id); else noteOpen.add(id);
      renderExList();
      const ta = document.querySelector<HTMLTextAreaElement>(`[data-in="exNote"][data-ex="${id}"]`); if (ta) ta.focus();
    },
    exHist: el => exHistSheet(ds(el, 'ex')),
    rest: el => {
      if (!rest) return;
      const d = ds(el, 'd');
      if (d === 'skip') { stopRest(); return; }
      rest.end += +d * 1000; rest.total = Math.max(rest.total, rest.end - Date.now());
      const r = document.getElementById('rest'); if (r) r.classList.remove('over');
      $('restLbl').textContent = 'מנוחה'; clearTimeout(restHide); tickRest();
    },
    startW: () => startWorkout(),
    endW: () => endWorkout(),
    details: el => {
      const on = el.getAttribute('aria-expanded') !== 'true';
      el.setAttribute('aria-expanded', String(on));
      const s = el.querySelector('span'); if (s) s.textContent = on ? 'הסתר פרטים' : 'הצג פרטים';
      $('det').classList.toggle('on', on);
    },
    openRecord: el => { summaryId = ds(el, 'id'); show('summary', true); },
    delRecord: el => ask('למחוק את האימון?', 'האימון יוסר מההיסטוריה ומנתוני ההתקדמות.', 'מחיקה', () => {
      history = history.filter(r => r.id !== ds(el, 'id')); saveHist(); summaryId = ''; show('history', true); toast('האימון נמחק');
    }, true),

    manageSplit: el => { manageOpen = ds(el, 'id'); show('manage', true); },
    toggleSplit: el => { const id = ds(el, 'id'); manageOpen = manageOpen === id ? '' : id; renderManage(); },
    moveSplit: el => {
      const i = splits.findIndex(s => s.id === ds(el, 'id')), j = i + +ds(el, 'd');
      if (i < 0 || j < 0 || j >= splits.length) return;
      [splits[i], splits[j]] = [splits[j], splits[i]]; saveSplits(); renderManage();
    },
    renameSplit: el => splitNameSheet(ds(el, 'id')),
    newSplit: () => splitNameSheet(),
    delSplit: el => {
      const s = splitById(ds(el, 'id')); if (!s) return;
      if (ses && ses.splitId === s.id) { toast('אי אפשר למחוק את היום של האימון הפעיל'); return; }
      ask(`למחוק את "${s.name}"?`, `היום וכל ${s.exercises.length} התרגילים שבו יימחקו. היסטוריית האימונים נשמרת.`, 'מחיקה', () => {
        splits = splits.filter(x => x.id !== s.id); saveSplits();
        if (activeSplit === s.id) { activeSplit = splits[0] ? splits[0].id : ''; save(K.active, activeSplit); }
        renderManage(); toast('היום נמחק');
      }, true);
    },
    moveEx: el => {
      const f = findEx(ds(el, 'id')); if (!f) return;
      const a = f.split.exercises, i = a.indexOf(f.ex), j = i + +ds(el, 'd');
      if (j < 0 || j >= a.length) return;
      [a[i], a[j]] = [a[j], a[i]]; saveSplits(); renderManage();
    },
    newEx: el => exEditor(ds(el, 'id')),
    editEx: el => { const f = findEx(ds(el, 'id')); if (f) exEditor(f.split.id, f.ex.id); },
    delEx: el => {
      const f = findEx(ds(el, 'id')); if (!f) return;
      ask(`למחוק את "${f.ex.name}"?`, 'התרגיל יוסר מהיום. אימונים קודמים נשארים בהיסטוריה.', 'מחיקה', () => {
        f.split.exercises = f.split.exercises.filter(x => x.id !== f.ex.id);
        delete setLog[f.ex.id]; if (ses) delete ses.st[f.ex.id];
        saveSplits(); saveLog(); saveSes(); closeModal(); renderManage(); toast('התרגיל נמחק');
      }, true);
    },
    step: el => {
      const form = el.closest('form'); if (!form) return;
      const inp = form.querySelector<HTMLInputElement>(`[name="${ds(el, 't')}"]`); if (!inp) return;
      const isSets = ds(el, 't') === 'sets';
      const v = Math.round(num(inp.value) + num(ds(el, 'd')));
      inp.value = String(isSets ? Math.max(1, Math.min(12, v)) : Math.max(0, Math.min(600, v)));
    },
    restPreset: el => { const form = el.closest('form'); const inp = form && form.querySelector<HTMLInputElement>('[name="rest"]'); if (inp) inp.value = ds(el, 's'); },
    preset: el => {
      if (ses) { toast('סיים את האימון הפעיל לפני החלפת תבנית'); return; }
      const p = ds(el, 'p');
      ask('להחליף את כל התוכנית?', p === 'phase' ? 'התוכנית תוחלף בפאזת ידיים · כתפיים · חזה · רגליים.' : 'התוכנית תוחלף בפיצול 4 הימים הקלאסי.', 'החלפה', () => {
        splits = clone(p === 'phase' ? PHASE_SPLITS : DEFAULT_SPLITS);
        activeSplit = splits[0].id; save(K.active, activeSplit); saveSplits(); manageOpen = ''; renderManage(); toast('התוכנית עודכנה');
      });
    },

    wRange: el => { weightRange = +ds(el, 'r') as 30 | 90 | 0; renderWeight(); },
    editWeight: el => weightSheet(ds(el, 'id')),
    delWeightRow: el => {
      const w = weights.find(x => x.id === ds(el, 'id')); if (!w) return;
      ask('למחוק את השקילה?', `${fmt(w.kg, 1)} ק״ג · ${fmtDay(w.date)}`, 'מחיקה', () => {
        weights = weights.filter(x => x.id !== w.id); saveWeights(); rerender(); toast('השקילה נמחקה');
      }, true);
    },
    delWeight: el => ask('למחוק את השקילה?', 'הפעולה לא ניתנת לביטול.', 'מחיקה', () => {
      weights = weights.filter(w => w.id !== ds(el, 'id')); saveWeights(); closeModal(); renderWeight(); toast('השקילה נמחקה');
    }, true),
    weightGoal: () => openModal(`<form class="pnl" data-form="weightGoal"><h2>יעד משקל</h2><p class="muted">היעד יופיע בגרף ובכרטיס המשקל. השאר ריק כדי לבטל.</p>
      <label class="fld"><span>יעד (${WU()})</span><input class="inp big" name="kg" inputmode="decimal" value="${weightGoal ? round(wOut(weightGoal), 1) : ''}" autofocus></label>
      <div class="btns"><button class="btn gold" type="submit">שמירה</button><button class="btn" type="button" data-act="closeModal">ביטול</button></div></form>`),

    goal: el => {
      nutri.goal = ds(el, 'g') as Goal; saveNutri();
      rerender();
    },
    toggleOverride: () => { overrideOpen = !overrideOpen; renderNutrition(); },
    clearOverride: () => { nutri.override = null; overrideOpen = false; saveNutri(); renderNutrition(); toast('חזרה לחישוב אוטומטי'); },
    tagFilter: el => { tagFilter = ds(el, 't') as TagKey | ''; renderNutrition(); },
    amt: el => {
      const m = meals.find(x => x.id === ds(el, 'meal')); const it = m && m.items.find(i => i.id === ds(el, 'id')); if (!it) return;
      const f = foodById(it.foodId); if (!f) return;
      it.amount = Math.max(f.step, round(it.amount + num(ds(el, 'd')) * f.step, 2));
      saveMeals(); renderNutrition();
    },
    delItem: el => {
      const m = meals.find(x => x.id === ds(el, 'meal')); if (!m) return;
      m.items = m.items.filter(i => i.id !== ds(el, 'id')); saveMeals(); renderNutrition();
    },
    swap: el => openChooser('swap', ds(el, 'meal'), ds(el, 'id')),
    addFood: el => openChooser('add', ds(el, 'meal')),
    chCat: el => { if (!chooser) return; chooser.cat = ds(el, 'c') as FoodCat | ''; el.parentElement!.querySelectorAll('.chipb').forEach(b => b.setAttribute('aria-pressed', String(b === el))); renderChooserList(); },
    chTag: el => { if (!chooser) return; const t = ds(el, 't') as TagKey; chooser.tag = chooser.tag === t ? '' : t; el.parentElement!.querySelectorAll('.chipb').forEach(b => b.setAttribute('aria-pressed', String(ds(b as HTMLElement, 't') === chooser!.tag))); renderChooserList(); },
    pickFood: el => {
      if (!chooser) return;
      const m = meals.find(x => x.id === chooser!.mealId); if (!m) return;
      const fid = ds(el, 'f'), a = num(ds(el, 'a'));
      if (chooser.mode === 'swap') { const it = m.items.find(i => i.id === chooser!.itemId); if (it) { it.foodId = fid; it.amount = a; } }
      else m.items.push({ id: uid('mi'), foodId: fid, amount: a, eaten: false });
      saveMeals(); chooser = null; closeModal(); renderNutrition();
    },
    customFood: () => customFoodForm(),
    editFood: el => customFoodForm(ds(el, 'f')),
    delFood: el => {
      const fid = ds(el, 'f'); const f = customFoods.find(x => x.id === fid); if (!f) return;
      const used = meals.some(m => m.items.some(i => i.foodId === fid));
      const keep = chooser ? clone(chooser) : null;
      ask(`למחוק את "${f.name}"?`, used ? 'המזון נמצא בתפריט ויוסר גם משם.' : 'המזון יוסר מהמאגר.', 'מחיקה', () => {
        customFoods = customFoods.filter(x => x.id !== fid); saveFoods();
        meals.forEach(m => { m.items = m.items.filter(i => i.foodId !== fid); }); saveMeals();
        if (keep) { chooser = keep; renderChooserList(); }
        toast('המזון נמחק');
      }, true);
    },
    backToChooser: () => backToChooser(),
    resetDay: () => ask('לאפס את סימוני היום?', 'כל הפריטים יסומנו כלא נאכלו. התפריט עצמו נשמר.', 'איפוס', () => {
      meals.forEach(m => m.items.forEach(i => { i.eaten = false; })); saveMeals(); renderNutrition();
    }),

    goNext: el => {
      const id = ds(el, 'id');
      if (!ses && splitById(id)) { activeSplit = id; save(K.active, id); }
      show('workouts', true);
    },
    wMode: el => { const m = ds(el, 'm'); show(m === 'plan' ? 'manage' : m === 'history' ? 'history' : 'workouts', true); },
    fillLast: el => {
      const f = findEx(ds(el, 'ex')); if (!f) return;
      const ls = lastSetsOf(f.ex); if (!ls) return;
      const L = logOf(f.ex);
      L.forEach((s, i) => { const x = ls[i] && ls[i].st === 'done' ? ls[i] : ls.filter(y => y.st === 'done').slice(-1)[0]; if (x) { s.kg = String(x.kg); s.reps = String(x.reps); } });
      saveLog(); renderExList(); toast('המשקלים והחזרות מולאו מהאימון הקודם');
    },
    resetAll: () => ask('לאפס את כל הנתונים?', 'האימונים, השקילות, הצעדים והתפריט יימחקו. אי אפשר לבטל את הפעולה.', 'איפוס', () => {
      try { storageKeys().filter(k => k.startsWith(NS)).forEach(k => localStorage.removeItem(k)); ['gymName', 'gymLog', 'gymSession', 'gymLast', 'gymHistory', 'gymSplit'].forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ }
      try { window.history.replaceState(null, '', '#home'); } catch { /* ignore */ }
      location.reload();
    }, true),

    /* תזונה – תפריט */
    sampleMenu: () => {
      const apply = () => { meals = defaultMeals(); saveMeals(); renderNutrition(); toast('התפריט לדוגמה נטען'); };
      if (meals.some(m => m.items.length)) ask('לטעון תפריט לדוגמה?', 'התפריט הנוכחי יוחלף בתפריט לדוגמה.', 'טעינה', apply); else apply();
    },
    clearMenu: () => ask('לנקות את התפריט?', 'כל הפריטים יוסרו מכל הארוחות. מאגר המזונות נשאר.', 'ניקוי', () => { meals = emptyMeals(); saveMeals(); renderNutrition(); }, true),

    /* צעדים */
    stepsDay: el => { stepsDay = ds(el, 'd'); renderSteps(); },
    stepAdj: el => {
      const inp = document.querySelector<HTMLInputElement>('#modal [name="n"]'); if (!inp) return;
      inp.value = String(Math.max(0, Math.min(150000, Math.round(num(inp.value) + num(ds(el, 'd'))))));
    },
    editSteps: () => stepsSheet(),
    editStepGoal: () => stepGoalSheet(),
    goalPreset: el => {
      const inp = document.querySelector<HTMLInputElement>('#modal [name="goal"]'); if (inp) inp.value = ds(el, 'v');
      el.parentElement!.querySelectorAll('.chipb').forEach(b => b.setAttribute('aria-pressed', String(b === el)));
    },

    /* התחברות */
    authMode: el => { authMode = ds(el, 'm') === 'signup' ? 'signup' : 'login'; renderAuth(); },
    togglePw: el => {
      const inp = el.parentElement && el.parentElement.querySelector('input'); if (!inp) return;
      inp.type = inp.type === 'password' ? 'text' : 'password';
      el.setAttribute('aria-label', inp.type === 'password' ? 'הצגת הסיסמה' : 'הסתרת הסיסמה');
    },
    guest: () => startSession('guest'),
    sso: el => {
      const p = ds(el, 'p') === 'apple' ? 'apple' : 'google';
      const label = p === 'apple' ? 'Apple' : 'Google';
      if (isNative()) { postNative({ type: 'gym-auth-request', provider: p }); toast(`פותח את חלון ההתחברות של \u2068${label}\u2069…`); return; }
      openModal(`<div class="pnl"><h2>כניסה עם ${label}</h2>
        <p class="muted">הכניסה עם ${label} עובדת באפליקציה המותקנת באייפון, שם החשבון מאומת ישירות מול ${label}. בגרסת הדפדפן הזו אין חיבור לשרת ההתחברות של ${label}.</p>
        <ul class="ul"><li>אפשר להירשם עם אימייל וסיסמה. החשבון נשמר במכשיר.</li><li>${authSes ? 'בהרשמה אפשר להעביר לחשבון את כל הנתונים של מצב האורח.' : 'אפשר להמשיך כאורח ולהירשם אחר כך, עם העברת כל הנתונים.'}</li></ul>
        <div class="btns">${authSes ? '' : '<button class="btn gold" data-act="guest">המשך כאורח</button>'}<button class="btn${authSes ? ' gold' : ''}" data-act="signupFromSheet">הרשמה עם אימייל</button>${authSes ? '<button class="btn" data-act="closeModal">סגירה</button>' : ''}</div></div>`);
    },
    signupFromSheet: () => { closeModal(); if (authSes) { ACT.guestToAccount($('tabs')); return; } authMode = 'signup'; renderAuth(); },
    logout: () => {
      const doIt = () => { try { localStorage.removeItem(AUTH_SES); } catch { /* ignore */ } try { window.history.replaceState(null, '', '#home'); } catch { /* ignore */ } location.reload(); };
      if (ses) ask('לצאת באמצע אימון?', 'האימון הפעיל יישמר ויחכה לך בכניסה הבאה.', 'יציאה', doIt); else doIt();
    },
    guestToAccount: () => { save('gym.auth.next', 'signup'); ACT.logout($('tabs')); },
    deleteAccount: () => {
      if (!authSes || authSes.id === 'guest') return;
      const id = authSes.id;
      ask('למחוק את החשבון?', 'החשבון וכל הנתונים שלו יימחקו מהמכשיר לצמיתות.', 'מחיקת החשבון', () => {
        try { storageKeys().filter(k => k.startsWith(nsOf(id))).forEach(k => localStorage.removeItem(k)); localStorage.removeItem(AUTH_SES); } catch { /* ignore */ }
        accounts = accounts.filter(a => a.id !== id); save(AUTH_ACC, accounts);
        try { window.history.replaceState(null, '', '#home'); } catch { /* ignore */ }
        location.reload();
      }, true);
    },
  };

  /* --- טפסים --- */
  const FORMS: Record<string, (form: HTMLFormElement, fd: FormData) => void> = {
    name: (_f, fd) => { profile.name = String(fd.get('name') || '').trim(); saveProfile(); closeModal(); rerender(); },
    split: (f, fd) => {
      const name = String(fd.get('name') || '').trim(); if (!name) return;
      const id = ds(f, 'id');
      if (id) { const s = splitById(id); if (s) s.name = name; }
      else { const s: Split = { id: uid('s'), name, exercises: [] }; splits.push(s); manageOpen = s.id; }
      saveSplits(); closeModal(); renderManage(); toast(id ? 'השם עודכן' : 'יום האימון נוסף');
    },
    ex: (f, fd) => {
      const name = String(fd.get('name') || '').trim(); if (!name) return;
      const sp = splitById(ds(f, 'split')); if (!sp) return;
      const rmin = Math.round(num(fd.get('rmin'))), rmax = Math.round(num(fd.get('rmax')));
      const reps = rmin && rmax && rmax > rmin ? `${rmin}–${rmax}` : String(rmin || rmax || 10);
      const data = {
        name, muscle: String(fd.get('muscle') || '').trim() || 'כללי',
        sets: Math.max(1, Math.min(12, Math.round(num(fd.get('sets'))) || 3)), reps,
        rest: Math.max(0, Math.min(600, Math.round(num(fd.get('rest'))))), note: String(fd.get('note') || '').trim(),
      };
      const id = ds(f, 'id');
      let e: Exercise;
      if (id) { const x = findEx(id); if (!x) return; Object.assign(x.ex, data); e = x.ex; }
      else { e = { id: uid('e'), ...data }; sp.exercises.push(e); }
      saveSplits(); resizeExercise(e); closeModal(); manageOpen = sp.id;
      rerender();
      toast(id ? 'התרגיל עודכן' : 'התרגיל נוסף');
    },
    weightAdd: (_f, fd) => {
      const kg = round(wIn(num(fd.get('kg'))), 2);
      if (kg < 20 || kg > 400) { toast('הזן משקל תקין'); return; }
      const date = String(fd.get('date') || todayStr());
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayStr()) { toast('בחר תאריך עד היום'); return; }
      weights.push({ id: uid('wt'), date, kg, note: String(fd.get('note') || '').trim(), created: Date.now() });
      saveWeights(); rerender(); toast('השקילה נשמרה');
    },
    weightEdit: (f, fd) => {
      const w = weights.find(x => x.id === ds(f, 'id')); if (!w) return;
      const kg = round(wIn(num(fd.get('kg'))), 2);
      if (kg < 20 || kg > 400) { toast('הזן משקל תקין'); return; }
      w.kg = kg; w.date = String(fd.get('date') || w.date); w.note = String(fd.get('note') || '').trim();
      saveWeights(); closeModal(); renderWeight(); toast('השקילה עודכנה');
    },
    weightGoal: (_f, fd) => {
      const kg = round(wIn(num(fd.get('kg'))), 2);
      weightGoal = kg >= 20 && kg <= 400 ? kg : 0; save(K.weightGoal, weightGoal); closeModal(); renderWeight();
    },
    override: (_f, fd) => {
      const o: Macros = { p: Math.round(num(fd.get('p'))), kcal: Math.round(num(fd.get('kcal'))), c: Math.round(num(fd.get('c'))), f: Math.round(num(fd.get('f'))) };
      if (!o.p || !o.kcal) { toast('הזן לפחות חלבון וקלוריות'); return; }
      nutri.override = o; overrideOpen = false; saveNutri(); renderNutrition(); toast('היעדים הידניים נשמרו');
    },
    food: (f, fd) => {
      const name = String(fd.get('name') || '').trim(); if (!name) return;
      const unit = (String(fd.get('unit')) === 'u' ? 'u' : 'g') as FoodUnit;
      const data: Food = {
        id: ds(f, 'id') || uid('cf'), name, cat: (String(fd.get('cat')) as FoodCat) || 'snack', unit,
        unitName: String(fd.get('unitName') || '').trim(), step: unit === 'g' ? 10 : 1,
        def: Math.max(unit === 'g' ? 10 : 1, num(fd.get('def')) || (unit === 'g' ? 100 : 1)),
        kcal: num(fd.get('kcal')), p: num(fd.get('p')), c: num(fd.get('c')), f: num(fd.get('f')),
        tags: fd.getAll('tag').map(String).filter((t): t is TagKey => TAG_ORDER.includes(t as TagKey)), custom: true,
      };
      if (!data.kcal) data.kcal = Math.round(data.p * 4 + data.c * 4 + data.f * 9);
      const i = customFoods.findIndex(x => x.id === data.id);
      if (i >= 0) customFoods[i] = data; else customFoods.push(data);
      saveFoods(); toast(i >= 0 ? 'המזון עודכן' : 'המזון נוסף למאגר');
      backToChooser();
    },


    auth: (_f, fd) => { void doAuth(fd); },
    steps: (_f, fd) => {
      setSteps(stepsDay, num(fd.get('n')), 'manual'); saveSteps(); closeModal(); renderSteps();
    },
    stepGoal: (_f, fd) => {
      const g = Math.round(num(fd.get('goal')));
      if (g < 1000 || g > 100000) { toast('הזן יעד בין 1,000 ל-100,000'); return; }
      profile.stepGoal = g; saveProfile(); closeModal(); renderSteps();
    },
  };
  /* --- מאזינים --- */
  document.addEventListener('click', e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el || (el as HTMLButtonElement).disabled) return;
    const fn = ACT[ds(el, 'act')];
    if (fn) { e.preventDefault(); fn(el); }
  });
  document.addEventListener('submit', e => {
    const f = e.target as HTMLFormElement;
    const fn = FORMS[ds(f, 'form')];
    if (fn) { e.preventDefault(); fn(f, new FormData(f)); }
  });
  document.addEventListener('input', e => {
    const t = e.target as HTMLInputElement;
    switch (ds(t, 'in')) {
      case 'set': {
        const f = findEx(ds(t, 'ex')); if (!f) return;
        const L = logOf(f.ex); const i = +ds(t, 'i'); const key = ds(t, 'f') as keyof SetValue;
        if (L[i]) { const raw = t.value.replace(/[^\d.,]/g, ''); L[i][key] = key === 'kg' && raw !== '' ? String(round(wIn(num(raw)), 3)) : raw; saveLog(); }
        if (ses) { const info = document.getElementById('runInfo'); const c = sesStats(); if (info) info.textContent = `${c.done}/${c.total} סטים · ${fmt(Math.round(wOut(c.vol)))} ${WU()} נפח`; }
        break;
      }
      case 'exNote': { const f = findEx(ds(t, 'ex')); if (f) { f.ex.note = t.value; saveSplits(); } break; }
      case 'chQ': if (chooser) { chooser.q = t.value; renderChooserList(); } break;
      case 'fallbackKg': { const v = wIn(num(t.value)); if (v >= 30 && v <= 300) { nutri.fallbackKg = round(v, 2); saveNutri(); } break; }
    }
  });
  document.addEventListener('change', e => {
    const t = e.target as HTMLInputElement;
    if (ds(t, 'in') === 'eaten') {
      const m = meals.find(x => x.id === ds(t, 'meal')); const it = m && m.items.find(i => i.id === ds(t, 'id'));
      if (it) { it.eaten = t.checked; saveMeals(); renderNutrition(); }
    }
    if (ds(t, 'in') === 'fallbackKg') renderNutrition();
  });
  document.addEventListener('focusout', e => {
    const t = e.target as HTMLElement;
    if (ds(t, 'in') === 'exNote') { const id = ds(t, 'ex'); const f = findEx(id); if (f && !f.ex.note) noteOpen.delete(id); }
  });
  $<HTMLInputElement>('photoInput').addEventListener('change', async e => {
    const inp = e.target as HTMLInputElement;
    const file = inp.files && inp.files[0];
    inp.value = '';
    if (!file) return;
    toast('מעבד את התמונה…');
    try {
      const data = await compressPhoto(file);
      if (setPhoto(data)) toast('תמונת הפרופיל עודכנה');
    } catch (err) {
      toast((err as Error).message || 'לא הצלחנו לעבד את התמונה');
    }
  });
  $('modal').addEventListener('click', e => { if (e.target === $('modal')) ACT.closeModal($('modal')); });
  $('confForm').addEventListener('submit', e => { e.preventDefault(); $('conf').classList.remove('on'); const cb = confirmCb; confirmCb = null; if (cb) cb(); });
  $('confNo').addEventListener('click', () => { $('conf').classList.remove('on'); confirmCb = null; });
  $('conf').addEventListener('click', e => { if (e.target === $('conf')) { $('conf').classList.remove('on'); confirmCb = null; } });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if ($('conf').classList.contains('on')) { $('conf').classList.remove('on'); confirmCb = null; }
    else if ($('modal').classList.contains('on')) ACT.closeModal($('modal'));
  });
  const onUrlChange = () => { if (consumeStepsFromUrl()) show('steps', false); else show(location.hash.slice(1) || 'home', false); };
  window.addEventListener('hashchange', onUrlChange);
  window.addEventListener('popstate', onUrlChange);
  window.addEventListener('pageshow', e => { if ((e as PageTransitionEvent).persisted) onUrlChange(); });

  setInterval(() => {
    if (ses && current === 'workouts') { const el = document.getElementById('elapsed'); if (el) el.textContent = dur(Date.now() - ses.start); }
    tickRest();
  }, 500);

  /* --- אתחול --- */
  $('tabs').innerHTML = TABS.map(t => `<button role="tab" data-act="go" data-v="${t.v}" aria-selected="false" aria-label="${t.label}"><span class="pill">${icon(t.icon)}</span><em>${t.label}</em><i></i></button>`).join('');
  /* גשרים לאפליקציה המותקנת (WebView) */
  const bridgeWin = window as unknown as {
    GymHealth?: { setSteps: (days: { date: string; steps: number }[]) => number };
    GymAuth?: { external: (p: { provider?: string; sub?: string; email?: string | null; name?: string | null }) => boolean };
  };
  bridgeWin.GymHealth = { setSteps: days => (Array.isArray(days) ? receiveSteps(days, 'health') : 0) };
  bridgeWin.GymAuth = { external: p => externalLogin(p) };
  window.addEventListener('message', e => {
    let d: unknown = e.data;
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch { return; } }
    const m = d as { type?: string; days?: { date: string; steps: number }[]; provider?: string; sub?: string; email?: string; name?: string; error?: string };
    if (!m || typeof m !== 'object') return;
    if (m.type === 'gym-health-steps' && Array.isArray(m.days)) receiveSteps(m.days, 'health');
    if (m.type === 'gym-auth-result') { if (m.error) toast(m.error); else externalLogin(m); }
  });

  if (consumeStepsFromUrl()) show('steps', false); else show(location.hash.slice(1) || 'home', false);
  if (authSes && !profile.name) window.setTimeout(nameSheet, 500);
  if (authSes && isNative()) postNative({ type: 'gym-ready' });
})();
