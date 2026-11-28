/**
 * @OnlyCurrentDoc
 * Skrypt ma dostęp wyłącznie do tego jednego arkusza – nie do Gmaila, Dysku ani innych plików.
 *
 * Zapisy na Adorację – wersja 2: zapisy jednorazowe, konta (telefon + PIN), deklaracje stałe, odwołania.
 * Zakładki tworzą się same. Stara zakładka „Zapisy” zostaje przemianowana na „Deklaracje stałe”.
 * Koordynator może dowolnie edytować i usuwać wiersze (nie zmieniaj tylko kolumn z ID).
 */
const TZ = 'Europe/Warsaw';
const DAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
const MAX_DAYS_AHEAD = 62;
const ANON_DAYS_AHEAD = 6; // bez konta: najwyżej tydzień do przodu (dziś + 6 dni)

const SHEETS = {
  users:    { name: 'Użytkownicy',        header: ['ID', 'Imię i nazwisko', 'Telefon', 'E-mail', 'Data rejestracji', 'PIN (zaszyfrowany)', 'Sól'] },
  standing: { name: 'Deklaracje stałe',   header: ['Data dodania', 'Dzień', 'Godzina', 'Imię i nazwisko', 'Telefon', 'Użytkownik ID', 'ID'] },
  once:     { name: 'Zapisy jednorazowe', header: ['Data zapisu', 'Data adoracji', 'Dzień', 'Godzina', 'Imię i nazwisko', 'Telefon', 'Użytkownik ID', 'ID'] },
  skips:    { name: 'Odwołania',          header: ['Data odwołania', 'Data adoracji', 'Godzina', 'Imię i nazwisko', 'Deklaracja ID', 'Użytkownik ID', 'ID'] },
};
// indeksy kolumn (od 0)
const U = { id: 0, name: 1, phone: 2, email: 3, reg: 4, hash: 5, salt: 6 };
const S = { added: 0, day: 1, hour: 2, name: 3, phone: 4, user: 5, id: 6 };
const O = { added: 0, date: 1, day: 2, hour: 3, name: 4, phone: 5, user: 6, id: 7 };
const K = { added: 0, date: 1, hour: 2, name: 3, decl: 4, user: 5, id: 6 };

// ---------- arkusze ----------
function sheet_(key) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const def = SHEETS[key];
  let sh = ss.getSheetByName(def.name);
  if (sh) return sh;
  const legacy = key === 'standing' && ss.getSheetByName('Zapisy');
  if (legacy) {
    sh = legacy.setName(def.name);
    sh.getRange(1, 1, 1, def.header.length).setValues([def.header]);
    const n = sh.getLastRow() - 1;
    if (n > 0) sh.getRange(2, S.id + 1, n, 1).setValues(Array.from({ length: n }, () => [newId_()]));
  } else {
    sh = ss.insertSheet(def.name);
    sh.appendRow(def.header);
    sh.setFrozenRows(1);
  }
  sh.getRange(1, 1, sh.getMaxRows(), def.header.length).setNumberFormat('@'); // wszystko jako tekst
  sh.getRange(1, 1, 1, def.header.length).setFontWeight('bold');
  return sh;
}
function rows_(key) {
  const sh = sheet_(key);
  const values = sh.getDataRange().getDisplayValues().slice(1);
  return values.map((r, i) => ({ r, row: i + 2 })).filter(x => x.r.some(c => String(c).trim()));
}
function append_(key, values) {
  const sh = sheet_(key);
  sh.appendRow(values.map(v => safe_(String(v == null ? '' : v))));
}

// ---------- narzędzia ----------
const newId_ = () => Utilities.getUuid().replace(/-/g, '').slice(0, 10);
const now_ = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');
const today_ = () => Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
const nowHour_ = () => Number(Utilities.formatDate(new Date(), TZ, 'H'));
const hourLabel_ = h => String(h).padStart(2, '0') + ':00';
const hourOf_ = s => parseInt(String(s), 10);
const dayIndex_ = s => DAYS.indexOf(String(s).trim());
const safe_ = s => /^[=+\-@]/.test(s) ? "'" + s : s; // tekst użytkownika nie może być formułą
const isDate_ = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s));
function utc_(s) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }
const dowOf_ = s => (utc_(s).getUTCDay() + 6) % 7;
function addDays_(s, n) { const d = utc_(s); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function normPhone_(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('48')) d = d.slice(2);
  return /^\d{9}$/.test(d) ? d : '';
}
function fail_(code) { throw new Error('API:' + code); }
function hash_(salt, pin) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin, Utilities.Charset.UTF_8));
}
function secret_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); props.setProperty('SECRET', s); }
  return s;
}
const sign_ = uid => Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(uid, secret_()));
const token_ = uid => uid + '.' + sign_(uid);
const publicUser_ = r => ({ name: r[U.name], phone: r[U.phone], email: r[U.email] });

function auth_(token) {
  const [uid, sig] = String(token || '').split('.');
  if (!uid || !sig || sig !== sign_(uid)) fail_('auth');
  const u = rows_('users').find(x => x.r[U.id] === uid);
  if (!u) fail_('auth');
  return { id: uid, r: u.r };
}

// ---------- liczenie ----------
function standingGrid_() {
  const grid = DAYS.map(() => Array(24).fill(0));
  rows_('standing').forEach(({ r }) => {
    const d = dayIndex_(r[S.day]), h = hourOf_(r[S.hour]);
    if (d >= 0 && h >= 0 && h < 24 && String(r[S.name]).trim()) grid[d][h]++;
  });
  return grid;
}
function week_(start) {
  const standing = rows_('standing').map(x => x.r).filter(r => String(r[S.name]).trim());
  const skips = new Set(rows_('skips').map(({ r }) => r[K.date] + '|' + r[K.decl]));
  const once = rows_('once').map(x => x.r);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays_(start, i), dow = dowOf_(date), counts = Array(24).fill(0), declared = Array(24).fill(0);
    standing.forEach(r => {
      const h = hourOf_(r[S.hour]);
      if (dayIndex_(r[S.day]) === dow && h >= 0 && h < 24 && !(r[S.id] && skips.has(date + '|' + r[S.id]))) { counts[h]++; declared[h]++; }
    });
    once.forEach(r => {
      const h = hourOf_(r[O.hour]);
      if (r[O.date] === date && h >= 0 && h < 24 && String(r[O.name]).trim()) { counts[h]++; if (r[O.user]) declared[h]++; }
    });
    // counts = wszyscy; declared = tylko osoby z kontem (stałe bez odwołanych + jednorazowe z kontem)
    days.push({ date, dow, counts, declared });
  }
  return days;
}
function mine_(uid) {
  const today = today_();
  const skips = rows_('skips').filter(({ r }) => r[K.user] === uid && r[K.date] >= today);
  const standing = rows_('standing').filter(({ r }) => r[S.user] === uid).map(({ r }) => ({
    id: r[S.id], day: dayIndex_(r[S.day]), hour: hourOf_(r[S.hour]),
    skips: skips.filter(x => x.r[K.decl] === r[S.id]).map(x => x.r[K.date]),
  })).filter(x => x.day >= 0).sort((a, b) => a.day - b.day || a.hour - b.hour);
  const once = rows_('once').filter(({ r }) => r[O.user] === uid && r[O.date] >= today)
    .map(({ r }) => ({ id: r[O.id], date: r[O.date], hour: hourOf_(r[O.hour]) }))
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.hour - b.hour);
  return { standing, once };
}

// ---------- wejście ----------
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function handle_(fn) {
  try { return json_(Object.assign({ ok: true }, fn())); }
  catch (err) {
    const m = String(err && err.message || err);
    return json_({ ok: false, error: m.startsWith('API:') ? m.slice(4) : 'server' });
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  return handle_(() => {
    if (p.view === 'week') {
      const start = isDate_(p.start) && p.start >= today_() ? p.start : today_();
      return { days: week_(start), today: today_(), hour: nowHour_() };
    }
    return { grid: standingGrid_() };
  });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'invalid' }); }
  return handle_(() => {
    const lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try { return route_(req); } finally { lock.releaseLock(); }
  });
}

function route_(q) {
  switch (q.action) {
    case 'register': {
      const name = String(q.name || '').trim(), phone = normPhone_(q.phone);
      const email = String(q.email || '').trim(), pin = String(q.pin || '');
      if (name.length < 3 || name.length > 80 || !phone || !/^\d{4}$/.test(pin)) fail_('invalid');
      if (email && (email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) fail_('invalid');
      if (rows_('users').some(({ r }) => r[U.phone] === phone)) fail_('phone_exists');
      const id = newId_(), salt = newId_();
      append_('users', [id, name, phone, email, now_(), hash_(salt, pin), salt]);
      return { token: token_(id), user: { name, phone, email }, mine: { standing: [], once: [] } };
    }
    case 'login': {
      const phone = normPhone_(q.phone), pin = String(q.pin || '');
      if (!phone) fail_('bad_login');
      const cache = CacheService.getScriptCache(), key = 'fail_' + phone;
      const fails = Number(cache.get(key) || 0);
      if (fails >= 5) fail_('locked');
      const u = rows_('users').find(({ r }) => r[U.phone] === phone);
      if (!u || hash_(u.r[U.salt], pin) !== u.r[U.hash]) { cache.put(key, String(fails + 1), 900); fail_('bad_login'); }
      cache.remove(key);
      return { token: token_(u.r[U.id]), user: publicUser_(u.r), mine: mine_(u.r[U.id]) };
    }
    case 'me': {
      const u = auth_(q.token);
      return { user: publicUser_(u.r), mine: mine_(u.id) };
    }
    case 'once': {
      const date = String(q.date || ''), hour = Number(q.hour);
      if (!isDate_(date) || !(hour >= 0 && hour <= 23)) fail_('invalid');
      const today = today_();
      if (date < today || (date === today && hour < nowHour_())) fail_('past');
      if (date > addDays_(today, MAX_DAYS_AHEAD)) fail_('too_far');
      let name, phone = '', uid = '';
      if (q.token) {
        const u = auth_(q.token);
        uid = u.id; name = u.r[U.name]; phone = u.r[U.phone];
        if (rows_('once').some(({ r }) => r[O.user] === uid && r[O.date] === date && hourOf_(r[O.hour]) === hour)) fail_('duplicate');
        // ma stałą deklarację na ten dzień tygodnia i godzinę: przywróć odwołany termin zamiast dodawać zapis jednorazowy
        const decl = rows_('standing').find(({ r }) => r[S.user] === uid && dayIndex_(r[S.day]) === dowOf_(date) && hourOf_(r[S.hour]) === hour);
        if (decl) {
          const skip = rows_('skips').find(({ r }) => r[K.decl] === decl.r[S.id] && r[K.date] === date);
          if (!skip) fail_('already_standing');
          sheet_('skips').deleteRow(skip.row);
          return { restored: true, mine: mine_(uid) };
        }
      } else {
        name = String(q.name || '').trim();
        if (name.length < 3 || name.length > 80) fail_('invalid');
        if (String(q.phone || '').trim()) { phone = normPhone_(q.phone); if (!phone) fail_('invalid'); }
        if (date > addDays_(today, ANON_DAYS_AHEAD)) fail_('anon_too_far');
      }
      append_('once', [now_(), date, DAYS[dowOf_(date)], hourLabel_(hour), name, phone, uid, newId_()]);
      return uid ? { mine: mine_(uid) } : {};
    }
    case 'declare': {
      const u = auth_(q.token), day = Number(q.day), hour = Number(q.hour);
      if (!(day >= 0 && day <= 6 && hour >= 0 && hour <= 23)) fail_('invalid');
      if (rows_('standing').some(({ r }) => r[S.user] === u.id && dayIndex_(r[S.day]) === day && hourOf_(r[S.hour]) === hour)) fail_('duplicate');
      append_('standing', [now_(), DAYS[day], hourLabel_(hour), u.r[U.name], u.r[U.phone], u.id, newId_()]);
      return { mine: mine_(u.id) };
    }
    case 'cancelOnce': {
      const u = auth_(q.token);
      const x = rows_('once').find(({ r }) => r[O.id] === q.id && r[O.user] === u.id);
      if (!x) fail_('not_found');
      sheet_('once').deleteRow(x.row);
      return { mine: mine_(u.id) };
    }
    case 'skip': {
      const u = auth_(q.token), date = String(q.date || '');
      const d = rows_('standing').find(({ r }) => r[S.id] === q.id && r[S.user] === u.id);
      if (!d) fail_('not_found');
      if (!isDate_(date) || dowOf_(date) !== dayIndex_(d.r[S.day])) fail_('invalid');
      if (date < today_()) fail_('past');
      if (!rows_('skips').some(({ r }) => r[K.decl] === q.id && r[K.date] === date)) {
        append_('skips', [now_(), date, d.r[S.hour], u.r[U.name], q.id, u.id, newId_()]);
      }
      return { mine: mine_(u.id) };
    }
    case 'unskip': {
      const u = auth_(q.token);
      const x = rows_('skips').find(({ r }) => r[K.decl] === q.id && r[K.date] === q.date && r[K.user] === u.id);
      if (x) sheet_('skips').deleteRow(x.row);
      return { mine: mine_(u.id) };
    }
    case 'undeclare': {
      const u = auth_(q.token);
      const x = rows_('standing').find(({ r }) => r[S.id] === q.id && r[S.user] === u.id);
      if (!x) fail_('not_found');
      sheet_('standing').deleteRow(x.row);
      return { mine: mine_(u.id) };
    }
    default:
      fail_('unknown_action');
  }
}
