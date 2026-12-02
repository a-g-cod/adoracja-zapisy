/**
 * @OnlyCurrentDoc
 * Skrypt ma dostęp wyłącznie do tego jednego arkusza – nie do Gmaila, Dysku ani innych plików.
 *
 * Zapisy na Adorację – wersja 2: zapisy jednorazowe, konta (telefon + PIN), deklaracje stałe, odwołania.
 * Zakładki tworzą się same. Stara zakładka „Zapisy” zostaje przemianowana na „Deklaracje stałe”.
 * Koordynator może dowolnie edytować i usuwać wiersze (nie zmieniaj tylko kolumn z ID).
 * Powiadomienia: skrypt łączy się też z usługami powiadomień telefonów (Google/Apple), wysyłając im tylko
 * techniczne „puknięcie” bez treści. Treść telefon pobiera z tego arkusza.
 */
const TZ = 'Europe/Warsaw';
const DAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
const MAX_DAYS_AHEAD = 62;
const ANON_DAYS_AHEAD = 6; // bez konta: najwyżej tydzień do przodu (dziś + 6 dni)

const SHEETS = {
  users:    { name: 'Użytkownicy',        header: ['ID', 'Imię i nazwisko', 'Telefon', 'E-mail', 'Data rejestracji', 'PIN (zaszyfrowany)', 'Sól', 'Status'] },
  standing: { name: 'Deklaracje stałe',   header: ['Data dodania', 'Dzień', 'Godzina', 'Imię i nazwisko', 'Telefon', 'Użytkownik ID', 'ID'] },
  once:     { name: 'Zapisy jednorazowe', header: ['Data zapisu', 'Data adoracji', 'Dzień', 'Godzina', 'Imię i nazwisko', 'Telefon', 'Użytkownik ID', 'ID'] },
  skips:    { name: 'Odwołania',          header: ['Data odwołania', 'Data adoracji', 'Godzina', 'Imię i nazwisko', 'Deklaracja ID', 'Użytkownik ID', 'ID'] },
  gone:     { name: 'Rezygnacje',         header: ['Data rezygnacji', 'Dzień', 'Godzina', 'Imię i nazwisko', 'Użytkownik ID', 'ID'] },
};
const GONE_DAYS = 28; // godzina jest „czarna” przez 4 tygodnie od rezygnacji ze stałej deklaracji (jeśli nikt jej nie zajmie)
// indeksy kolumn (od 0)
const U = { id: 0, name: 1, phone: 2, email: 3, reg: 4, hash: 5, salt: 6, status: 7 };
const S = { added: 0, day: 1, hour: 2, name: 3, phone: 4, user: 5, id: 6 };
const O = { added: 0, date: 1, day: 2, hour: 3, name: 4, phone: 5, user: 6, id: 7 };
const K = { added: 0, date: 1, hour: 2, name: 3, decl: 4, user: 5, id: 6 };
const G = { added: 0, day: 1, hour: 2, name: 3, user: 4, id: 5 };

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
// rezygnacje ze stałych deklaracji (do kolorowania godzin na czarno)
function goneRows_() {
  return rows_('gone').map(({ r }) => ({ date: String(r[G.added]).slice(0, 10), day: dayIndex_(r[G.day]), hour: hourOf_(r[G.hour]), user: r[G.user] }))
    .filter(g => isDate_(g.date) && g.day >= 0 && g.hour >= 0 && g.hour < 24);
}
function goneGrid_() {
  const grid = DAYS.map(() => Array(24).fill(0)), from = addDays_(today_(), -GONE_DAYS);
  goneRows_().forEach(g => { if (g.date >= from) grid[g.day][g.hour]++; });
  return grid;
}
// ---------- kolor osoby (widzi go tylko koordynator w zakładce Użytkownicy) ----------
const STATUS = {
  orange: ['pomarańczowy: odwołany stały termin', '#fce5cd', '#000000'],
  green:  ['zielony: zadeklarowany', '#d9ead3', '#000000'],
  black:  ['czarny: zrezygnował ze stałej deklaracji', '#434343', '#ffffff'],
  red:    ['czerwony: brak zapisów', '#f4cccc', '#000000'],
};
function statusOf_(uid, data) {
  const today = today_(), decls = new Set(data.standing.filter(r => r[S.user] === uid).map(r => r[S.id]));
  if (data.skips.some(r => r[K.user] === uid && r[K.date] >= today && decls.has(r[K.decl]))) return 'orange';
  if (decls.size || data.once.some(r => r[O.user] === uid && r[O.date] >= today)) return 'green';
  if (data.gone.some(r => r[G.user] === uid)) return 'black';
  return 'red';
}
function setStatus_(only) {
  const users = rows_('users'), sh = sheet_('users');
  if (sh.getRange(1, U.status + 1).getDisplayValue() !== 'Status') sh.getRange(1, U.status + 1).setValue('Status').setFontWeight('bold');
  const data = { standing: rows_('standing').map(x => x.r), skips: rows_('skips').map(x => x.r), once: rows_('once').map(x => x.r), gone: rows_('gone').map(x => x.r) };
  users.filter(({ r }) => !only || r[U.id] === only).forEach(({ r, row }) => {
    const st = STATUS[statusOf_(r[U.id], data)];
    if (r[U.status] !== st[0]) sh.getRange(row, U.status + 1).setValue(st[0]);
    sh.getRange(row, 1, 1, U.status + 1).setBackground(st[1]).setFontColor(st[2]);
  });
}
/** Koordynator może uruchomić ręcznie: odświeża kolory wszystkich osób w zakładce Użytkownicy. */
function odswiezStatusy() { setStatus_(); }
function week_(start) {
  const standing = rows_('standing').map(x => x.r).filter(r => String(r[S.name]).trim());
  const skips = new Set(rows_('skips').map(({ r }) => r[K.date] + '|' + r[K.decl]));
  const once = rows_('once').map(x => x.r);
  const gone = goneRows_();
  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays_(start, i), dow = dowOf_(date), counts = Array(24).fill(0), declared = Array(24).fill(0);
    const skipped = Array(24).fill(0), withdrawn = Array(24).fill(0);
    standing.forEach(r => {
      const h = hourOf_(r[S.hour]);
      if (dayIndex_(r[S.day]) !== dow || !(h >= 0 && h < 24)) return;
      if (r[S.id] && skips.has(date + '|' + r[S.id])) skipped[h]++; else { counts[h]++; declared[h]++; }
    });
    gone.forEach(g => { if (g.day === dow && date >= g.date && date <= addDays_(g.date, GONE_DAYS)) withdrawn[g.hour]++; });
    once.forEach(r => {
      const h = hourOf_(r[O.hour]);
      if (r[O.date] === date && h >= 0 && h < 24 && String(r[O.name]).trim()) { counts[h]++; if (r[O.user]) declared[h]++; }
    });
    // counts = wszyscy; declared = tylko osoby z kontem (stałe bez odwołanych + jednorazowe z kontem)
    // skipped = odwołane stałe terminy (pomarańczowe), withdrawn = niedawne rezygnacje ze stałej (czarne)
    days.push({ date, dow, counts, declared, skipped, withdrawn });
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
  if (p.view === 'ics') return p.k === 'pilne' ? urgentCalendar_() : calendar_(p.k);
  return handle_(() => {
    if (p.view === 'week') {
      const start = isDate_(p.start) && p.start >= today_() ? p.start : today_();
      return { days: week_(start), today: today_(), hour: nowHour_() };
    }
    if (p.view === 'pushkey') return { key: vapid_().pub };
    if (p.view === 'pushcheck') { // diagnostyka podpisu (adresat testowy, nieużywalny do wysyłki)
      const a = vapidAuth_('https://test.invalid/x'); return { auth: a };
    }
    if (p.view === 'inbox') return { messages: /^[0-9a-f]{64}$/.test(String(p.k)) ? inbox_(p.k).map(m => ({ id: m.id, title: m.title, body: m.body, url: m.url, tag: m.tag })) : [] };
    return { grid: standingGrid_(), gone: goneGrid_() };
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
      setStatus_(id);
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
          setStatus_(uid);
          return { restored: true, mine: mine_(uid) };
        }
      } else {
        name = String(q.name || '').trim();
        if (name.length < 3 || name.length > 80) fail_('invalid');
        if (String(q.phone || '').trim()) { phone = normPhone_(q.phone); if (!phone) fail_('invalid'); }
        if (date > addDays_(today, ANON_DAYS_AHEAD)) fail_('anon_too_far');
      }
      const oid = newId_();
      append_('once', [now_(), date, DAYS[dowOf_(date)], hourLabel_(hour), name, phone, uid, oid]);
      // w zakładce zapisów: zielony = z kontem, żółty = bez rejestracji
      const sh = sheet_('once'); sh.getRange(sh.getLastRow(), 1, 1, SHEETS.once.header.length).setBackground(uid ? '#d9ead3' : '#fff2cc');
      if (uid) setStatus_(uid);
      // gość dostaje ID zapisu (nigdzie publicznie nie pokazywane), żeby po założeniu konta przenieść zapis do konta
      return uid ? { mine: mine_(uid) } : { id: oid };
    }
    case 'claim': {
      // przeniesienie zapisów bez konta, zapamiętanych na tym telefonie, do konta zalogowanej osoby
      const u = auth_(q.token), items = Array.isArray(q.items) ? q.items.slice(0, 30) : [];
      const norm = v => String(v || '').replace(/^'/, '').trim().replace(/\s+/g, ' ').toLowerCase();
      const today = today_(), nh = nowHour_(), sh = sheet_('once');
      let claimed = 0; const done = [];
      for (const it of items) {
        const date = String(it.date || ''), hour = Number(it.hour);
        if (!isDate_(date) || !(hour >= 0 && hour <= 23)) continue;
        if (date < today || (date === today && hour < nh)) { done.push({ date, hour }); continue; }
        const rows = rows_('once');
        const x = rows.find(({ r }) => !r[O.user] && r[O.date] === date && hourOf_(r[O.hour]) === hour && (it.id
          ? r[O.id] === String(it.id)
          // starsze zapisy bez ID: to samo imię i nazwisko co w koncie i ten sam (albo pusty) telefon
          : norm(r[O.name]) === norm(it.name) && norm(it.name) === norm(u.r[U.name]) && (!r[O.phone] || r[O.phone] === u.r[U.phone])));
        if (!x) continue;
        const dup = rows.some(({ r }) => r[O.user] === u.id && r[O.date] === date && hourOf_(r[O.hour]) === hour) ||
          rows_('standing').some(({ r }) => r[S.user] === u.id && dayIndex_(r[S.day]) === dowOf_(date) && hourOf_(r[S.hour]) === hour);
        if (dup) { if (it.id) sh.deleteRow(x.row); done.push({ date, hour }); continue; } // ta sama osoba już ma ten termin
        sh.getRange(x.row, O.name + 1, 1, 3).setValues([[safe_(u.r[U.name]), safe_(x.r[O.phone] || u.r[U.phone]), u.id]]);
        sh.getRange(x.row, 1, 1, SHEETS.once.header.length).setBackground('#d9ead3');
        claimed++; done.push({ date, hour });
      }
      if (claimed) setStatus_(u.id);
      return { claimed, done, mine: mine_(u.id) };
    }
    case 'declare': {
      const u = auth_(q.token), day = Number(q.day), hour = Number(q.hour);
      if (!(day >= 0 && day <= 6 && hour >= 0 && hour <= 23)) fail_('invalid');
      if (rows_('standing').some(({ r }) => r[S.user] === u.id && dayIndex_(r[S.day]) === day && hourOf_(r[S.hour]) === hour)) fail_('duplicate');
      append_('standing', [now_(), DAYS[day], hourLabel_(hour), u.r[U.name], u.r[U.phone], u.id, newId_()]);
      setStatus_(u.id);
      return { mine: mine_(u.id) };
    }
    case 'cancelOnce': {
      const u = auth_(q.token);
      const x = rows_('once').find(({ r }) => r[O.id] === q.id && r[O.user] === u.id);
      if (!x) fail_('not_found');
      sheet_('once').deleteRow(x.row);
      setStatus_(u.id);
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
      setStatus_(u.id);
      return { mine: mine_(u.id) };
    }
    case 'unskip': {
      const u = auth_(q.token);
      const x = rows_('skips').find(({ r }) => r[K.decl] === q.id && r[K.date] === q.date && r[K.user] === u.id);
      if (x) sheet_('skips').deleteRow(x.row);
      setStatus_(u.id);
      return { mine: mine_(u.id) };
    }
    case 'undeclare': {
      const u = auth_(q.token);
      const x = rows_('standing').find(({ r }) => r[S.id] === q.id && r[S.user] === u.id);
      if (!x) fail_('not_found');
      append_('gone', [now_(), x.r[S.day], x.r[S.hour], u.r[U.name], u.id, newId_()]);
      sheet_('standing').deleteRow(x.row);
      setStatus_(u.id);
      return { mine: mine_(u.id) };
    }
    case 'calKey': {
      // prywatny adres kalendarza do subskrypcji; reset = nowy adres, stary przestaje działać
      const u = auth_(q.token), props = PropertiesService.getScriptProperties();
      if (q.reset) props.setProperty('calv_' + u.id, String(Number(props.getProperty('calv_' + u.id) || 0) + 1));
      return { key: calKey_(u.id) };
    }
    case 'pushSave': {
      const u = auth_(q.token), ep = String(q.endpoint || '');
      if (!PUSH_HOSTS.test(ep) || ep.length > 1000) fail_('bad_endpoint');
      const key = epKey_(ep), rem = !!q.reminders, urg = !!q.urgent;
      const x = rows_('push').find(({ r }) => r[P.key] === key);
      if (x) sheet_('push').deleteRow(x.row);
      if (rem || urg) { append_('push', [now_(), u.id, u.r[U.name], rem ? 'tak' : 'nie', urg ? 'tak' : 'nie', key, ep]); ensureTrigger_(); }
      return { push: { reminders: rem, urgent: urg } };
    }
    case 'pushGet': {
      const u = auth_(q.token), key = epKey_(String(q.endpoint || ''));
      const x = rows_('push').find(({ r }) => r[P.key] === key && r[P.user] === u.id);
      return { push: { reminders: !!x && x.r[P.rem] === 'tak', urgent: !!x && x.r[P.urg] === 'tak' } };
    }
    case 'pushTest': {
      const u = auth_(q.token), key = epKey_(String(q.endpoint || ''));
      const s = subs_().find(x => x.key === key && x.user === u.id);
      if (!s) fail_('not_found');
      const code = deliver_(s, { title: 'Adoracja: próba powiadomienia', body: 'Działa! Tak będą wyglądać przypomnienia o Twoich godzinach.', url: './#konto', tag: 'test' }, 600);
      if (!(code >= 200 && code < 300)) fail_('push_failed:' + lastPush_);
      return {};
    }
    default:
      fail_('unknown_action');
  }
}

// =====================================================================
// ---------- powiadomienia na telefon (Web Push, bez Firebase) ----------
// Treść powiadomień NIE przechodzi przez Google ani Apple: telefon dostaje tylko „puknięcie”,
// a tekst pobiera sam z tego arkusza (doGet view=inbox). Wysyłka co 15 minut przez wyzwalacz czasowy.
// =====================================================================
const PUSH_SUBJECT = 'https://a-g-cod.github.io/adoracja-zapisy/';
const PUSH_HOSTS = /^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//i;
const URGENT_WINDOW_H = 48;      // pilne: luki w najbliższych 48 godzinach
const URGENT_FROM = 7, URGENT_TO = 21; // pilne wysyłamy tylko między 7:00 a 21:00
const URGENT_DAILY_MAX = 3;      // najwyżej 3 pilne powiadomienia dziennie na telefon
const EVENING_HOUR = 19;         // przypomnienie dzień wcześniej od 19:00
SHEETS.push = { name: 'Powiadomienia', header: ['Data dodania', 'Użytkownik ID', 'Imię i nazwisko', 'Przypomnienia', 'Pilne', 'Klucz', 'Adres telefonu (techniczny)'] };
const P = { added: 0, user: 1, name: 2, rem: 3, urg: 4, key: 5, ep: 6 };

// --- bajty i kodowanie
const u8_ = a => Array.from(a, b => (b + 256) % 256);
const s8_ = a => a.map(b => b > 127 ? b - 256 : b);
const ascii_ = s => Array.from(String(s), c => c.charCodeAt(0) & 255);
const sha256b_ = bytes => u8_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s8_(bytes)));
const hmac_ = (key, data) => u8_(Utilities.computeHmacSha256Signature(s8_(data), s8_(key)));
const hex_ = bytes => bytes.map(b => ('0' + b.toString(16)).slice(-2)).join('');
const b64u_ = bytes => Utilities.base64EncodeWebSafe(s8_(bytes)).replace(/=+$/, '');
const big_ = bytes => BigInt('0x' + (hex_(bytes) || '0'));
const be32_ = x => { const h = x.toString(16).padStart(64, '0'); const out = []; for (let i = 0; i < 64; i += 2) out.push(parseInt(h.substr(i, 2), 16)); return out; };
const epKey_ = ep => hex_(sha256b_(ascii_(ep)));

// --- ECDSA P-256 (ES256) do podpisu VAPID
const EC_ = (() => {
  const B = BigInt, Z = B(0), ONE = B(1), TWO = B(2), THREE = B(3), FOUR = B(4), EIGHT = B(8);
  const p = B('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  const n = B('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  const G = [B('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), B('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'), ONE];
  const mod = (a, m) => { const r = a % m; return r < Z ? r + m : r; };
  const pow = (b, e, m) => { let r = ONE; b = mod(b, m); while (e > Z) { if (e & ONE) r = r * b % m; b = b * b % m; e >>= ONE; } return r; };
  const inv = (a, m) => pow(a, m - TWO, m);
  function dbl(P) {
    if (!P) return null; const [X, Y, Zc] = P; if (Y === Z) return null;
    const d = Zc * Zc % p, g = Y * Y % p, be = X * g % p, al = THREE * mod(X - d, p) * (X + d) % p;
    const X3 = mod(al * al - EIGHT * be, p), Z3 = mod((Y + Zc) * (Y + Zc) - g - d, p), Y3 = mod(al * (FOUR * be - X3) - EIGHT * g * g, p);
    return [X3, Y3, Z3];
  }
  function add(P, Q) {
    if (!P) return Q; if (!Q) return P;
    const [X1, Y1, Z1] = P, [X2, Y2, Z2] = Q;
    const z1 = Z1 * Z1 % p, z2 = Z2 * Z2 % p, U1 = X1 * z2 % p, U2 = X2 * z1 % p, S1 = Y1 * Z2 * z2 % p, S2 = Y2 * Z1 * z1 % p;
    const H = mod(U2 - U1, p), r = mod(S2 - S1, p);
    if (H === Z) return r === Z ? dbl(P) : null;
    const HH = H * H % p, HHH = H * HH % p, V = U1 * HH % p;
    const X3 = mod(r * r - HHH - TWO * V, p), Y3 = mod(r * (V - X3) - S1 * HHH, p), Z3 = Z1 * Z2 * H % p;
    return [X3, Y3, Z3];
  }
  function mul(k, P) { let R = null; for (let i = k.toString(2), j = 0; j < i.length; j++) { R = dbl(R); if (i[j] === '1') R = add(R, P); } return R; }
  function affine(P) { const zi = inv(P[2], p), zi2 = zi * zi % p; return { x: P[0] * zi2 % p, y: P[1] * zi2 % p * zi % p }; }
  function sign(hash, d) { // RFC 6979 (deterministyczne k)
    const x = be32_(d), h1 = be32_(mod(big_(hash), n));
    let V = Array(32).fill(1), K = Array(32).fill(0);
    K = hmac_(K, V.concat([0], x, h1)); V = hmac_(K, V);
    K = hmac_(K, V.concat([1], x, h1)); V = hmac_(K, V);
    for (;;) {
      V = hmac_(K, V); const k = big_(V);
      if (k > Z && k < n) {
        const r = affine(mul(k, G)).x % n;
        const s = r === Z ? Z : inv(k, n) * mod(big_(hash) + r * d, n) % n;
        if (r !== Z && s !== Z) return be32_(r).concat(be32_(s));
      }
      K = hmac_(K, V.concat([0])); V = hmac_(K, V);
    }
  }
  return { n, G, mul, affine, sign, Z };
})();

function vapid_() {
  const props = PropertiesService.getScriptProperties();
  let d = props.getProperty('VAPID_D'), pub = props.getProperty('VAPID_PUB');
  if (!d || !pub) {
    let k = EC_.Z;
    while (k === EC_.Z) k = big_(sha256b_(ascii_(Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid() + Date.now()))) % EC_.n;
    const P = EC_.affine(EC_.mul(k, EC_.G));
    d = k.toString(16); pub = b64u_([4].concat(be32_(P.x), be32_(P.y)));
    props.setProperty('VAPID_D', d); props.setProperty('VAPID_PUB', pub);
  }
  return { d: BigInt('0x' + d), pub };
}
function vapidAuth_(endpoint) {
  const aud = endpoint.match(/^https:\/\/[^/]+/i)[0], v = vapid_();
  const cache = CacheService.getScriptCache(), ck = 'jwt_' + aud;
  let jwt = cache.get(ck);
  if (!jwt) {
    const enc = o => b64u_(ascii_(JSON.stringify(o)));
    const input = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: PUSH_SUBJECT });
    jwt = input + '.' + b64u_(EC_.sign(sha256b_(ascii_(input)), v.d));
    cache.put(ck, jwt, 6 * 3600);
  }
  return 'vapid t=' + jwt + ', k=' + v.pub;
}

// --- subskrypcje i skrzynka wiadomości
function subs_() {
  return rows_('push').map(({ r, row }) => ({ row, user: r[P.user], rem: r[P.rem] === 'tak', urg: r[P.urg] === 'tak', key: r[P.key], ep: r[P.ep] }))
    .filter(s => s.key && PUSH_HOSTS.test(s.ep));
}
function inbox_(key) {
  let box = []; try { box = JSON.parse(CacheService.getScriptCache().get('inbox_' + key) || '[]'); } catch (e) {}
  return box.filter(m => m.at > Date.now() - 6 * 3600 * 1000);
}
let lastPush_ = '';
function deliver_(sub, msg, ttl) {
  const box = inbox_(sub.key);
  box.push(Object.assign({ id: newId_(), at: Date.now() }, msg));
  CacheService.getScriptCache().put('inbox_' + sub.key, JSON.stringify(box.slice(-10)), 6 * 3600);
  let code = 0;
  try {
    const res = UrlFetchApp.fetch(sub.ep, { method: 'post', payload: '', muteHttpExceptions: true,
      headers: { Authorization: vapidAuth_(sub.ep), TTL: String(ttl || 3600), Urgency: 'high' } });
    code = res.getResponseCode();
    lastPush_ = code + ' ' + String(res.getContentText() || '').replace(/\s+/g, ' ').slice(0, 160);
  } catch (e) { code = 0; lastPush_ = 'wyjątek: ' + String(e && e.message || e).slice(0, 160); }
  if (code >= 400 || code === 0) console.log('Push ' + sub.ep.slice(0, 40) + '… → ' + lastPush_);
  if (code === 404 || code === 410) { // telefon wyrejestrował powiadomienia: usuń wpis
    const x = rows_('push').find(({ r }) => r[P.key] === sub.key);
    if (x) sheet_('push').deleteRow(x.row);
  }
  return code;
}
function ensureTrigger_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('PUSH_TRIGGER') === 'ok') return;
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'powiadomienia')) {
    ScriptApp.newTrigger('powiadomienia').timeBased().everyMinutes(15).create();
  }
  props.setProperty('PUSH_TRIGGER', 'ok');
}
/** Uruchom raz ręcznie, jeśli powiadomienia nie ruszyły same (Uruchom → wlaczPowiadomienia). */
function wlaczPowiadomienia() {
  PropertiesService.getScriptProperties().deleteProperty('PUSH_TRIGGER');
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'powiadomienia').forEach(t => ScriptApp.deleteTrigger(t));
  ensureTrigger_(); vapid_(); sheet_('push');
  // to wywołanie wymusza zgodę Google na „łączenie z usługą zewnętrzną” (wysyłka do telefonów)
  const code = UrlFetchApp.fetch('https://fcm.googleapis.com/', { muteHttpExceptions: true }).getResponseCode();
  console.log('Powiadomienia włączone: sprawdzanie co 15 minut. Połączenie z usługą powiadomień: OK (' + code + ').');
}

// --- co wysyłamy
const DAYS_LC = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];
const range_ = h => hourLabel_(h) + '–' + hourLabel_((h + 1) % 24);
const dateLabel_ = d => DAYS_LC[dowOf_(d)] + ' ' + Number(d.slice(8)) + '.' + d.slice(5, 7);
const when_ = (d, h) => `${dateLabel_(d)}, godz. ${range_(h)}`;
function slotsOn_(date) {
  const dow = dowOf_(date), out = [];
  const skips = new Set(rows_('skips').filter(({ r }) => r[K.date] === date).map(({ r }) => r[K.decl]));
  rows_('standing').forEach(({ r }) => { const h = hourOf_(r[S.hour]); if (r[S.user] && dayIndex_(r[S.day]) === dow && h >= 0 && h < 24 && !skips.has(r[S.id])) out.push({ uid: r[S.user], hour: h }); });
  rows_('once').forEach(({ r }) => { const h = hourOf_(r[O.hour]); if (r[O.user] && r[O.date] === date && h >= 0 && h < 24) out.push({ uid: r[O.user], hour: h }); });
  return out;
}
function byUser_(slots) {
  const m = new Map();
  slots.forEach(s => { if (!m.has(s.uid)) m.set(s.uid, []); if (!m.get(s.uid).includes(s.hour)) m.get(s.uid).push(s.hour); });
  m.forEach(v => v.sort((a, b) => a - b));
  return m;
}

/** Wywoływane co 15 minut przez wyzwalacz. */
function powiadomienia() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try { tick_(new Date()); } finally { lock.releaseLock(); }
}
function tick_(at) {
  const props = PropertiesService.getScriptProperties();
  const D = Utilities.formatDate(at, TZ, 'yyyy-MM-dd'), H = Number(Utilities.formatDate(at, TZ, 'H'));
  const subs = subs_(), sent = [];
  if (props.getProperty('statusDay') !== D) { props.setProperty('statusDay', D); try { setStatus_(); } catch (e) {} }
  const send = (flag, uid, msg, ttl) => subs.filter(s => s[flag] && s.user === uid).forEach(s => sent.push([s.key, deliver_(s, msg, ttl)]));

  // przypomnienia: pamiętamy, komu i o który termin już przypomnieliśmy, żeby zapisy zrobione
  // tuż przed godziną (np. o 20:50 na 21:00) też dostały przypomnienie przy najbliższym uruchomieniu
  const M = H * 60 + Number(Utilities.formatDate(at, TZ, 'm'));
  let done = {}; try { done = JSON.parse(props.getProperty('remSent') || '{}'); } catch (e) {}
  const keep = addDays_(D, -1); Object.keys(done).forEach(k => { if (k.split('|')[1] < keep) delete done[k]; });
  // 1) wieczorem dzień wcześniej (19:00–22:00), raz na osobę
  if (H >= EVENING_HOUR && H < 22) {
    const T = addDays_(D, 1);
    byUser_(slotsOn_(T)).forEach((hours, uid) => {
      const k = 'e|' + T + '|' + uid; if (done[k]) return; done[k] = 1;
      send('rem', uid, { title: 'Jutro Twoja adoracja', body: hours.map(h => when_(T, h)).join('\n'), url: './#konto', tag: 'rem-' + T }, 6 * 3600);
    });
  }
  // 2) godzinę przed: terminy, które zaczynają się w ciągu najbliższych 60 minut
  [D, addDays_(D, 1)].forEach((date, off) => slotsOn_(date).forEach(x => {
    const ahead = off * 1440 + x.hour * 60 - M;
    if (ahead <= 0 || ahead > 60) return;
    const k = 'h|' + date + '|' + x.hour + '|' + x.uid; if (done[k]) return; done[k] = 1;
    send('rem', x.uid, { title: ahead > 30 ? 'Za godzinę Twoja adoracja' : 'Wkrótce Twoja adoracja', body: when_(date, x.hour), url: './#konto', tag: 'rem-' + date + '|' + x.hour }, 3600);
  }));
  props.setProperty('remSent', JSON.stringify(done));
  // 3) pilne: godzina, która była obsadzona, a teraz nikogo nie ma (odwołanie lub rezygnacja)
  const days = week_(D), covered = [], gaps = [];
  days.forEach((d, i) => d.declared.forEach((n, h) => {
    const ahead = i * 24 + h - H; // za ile godzin
    if (ahead < 1) return;
    const key = d.date + '|' + h;
    if (n > 0) covered.push(key);
    else if (ahead <= URGENT_WINDOW_H) gaps.push({ key, date: d.date, hour: h });
  }));
  if (H >= URGENT_FROM && H < URGENT_TO) {
    const prevRaw = props.getProperty('urgentCovered');
    props.setProperty('urgentCovered', JSON.stringify(covered));
    if (prevRaw) {
      const prev = new Set(JSON.parse(prevRaw)), fresh = gaps.filter(g => prev.has(g.key));
      if (fresh.length) {
        const caps = JSON.parse(props.getProperty('urgentCaps') || '{}');
        if (caps.date !== D) { caps.date = D; caps.n = {}; }
        const list = fresh.slice(0, 4).map(g => when_(g.date, g.hour)).join('\n') + (fresh.length > 4 ? `\ni ${fresh.length - 4} więcej` : '');
        const msg = fresh.length === 1
          ? { title: 'Pilne: wolna godzina adoracji', body: list, url: './#pilne', tag: 'urg-' + fresh[0].key }
          : { title: `Pilne: ${fresh.length} wolne godziny adoracji`, body: list, url: './#pilne', tag: 'urg-' + D + '-' + H };
        // nie powiadamiamy osoby, która sama odwołała tę godzinę
        const own = new Set(rows_('skips').filter(({ r }) => fresh.some(g => g.date === r[K.date] && g.hour === hourOf_(r[K.hour]))).map(({ r }) => r[K.user]));
        subs.filter(s => s.urg && !(fresh.length === 1 && own.has(s.user)) && (caps.n[s.key] || 0) < URGENT_DAILY_MAX).forEach(s => {
          caps.n[s.key] = (caps.n[s.key] || 0) + 1; sent.push([s.key, deliver_(s, msg, 3 * 3600)]);
        });
        props.setProperty('urgentCaps', JSON.stringify(caps));
      }
    }
  } else if (!props.getProperty('urgentCovered')) props.setProperty('urgentCovered', JSON.stringify(covered));
  return sent;
}

// ---------- subskrypcja kalendarza (tylko odczyt; kalendarz sam pobiera ten adres) ----------
const calKey_ = uid => uid + '.' + sign_(uid + ':cal:' + (PropertiesService.getScriptProperties().getProperty('calv_' + uid) || '0')).replace(/=+$/, '');
function calendar_(key) {
  const uid = String(key || '').split('.')[0];
  const ok = uid && String(key) === calKey_(uid) && rows_('users').some(x => x.r[U.id] === uid);
  const loc = (d, h) => d.replace(/-/g, '') + 'T' + ('0' + h).slice(-2) + '0000';
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Adoracja Bochnia//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Adoracja', 'X-WR-TIMEZONE:Europe/Warsaw', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Warsaw',
    'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
    'END:VTIMEZONE'];
  const ev = (uidEv, date, hour, extra, desc) => {
    const end = hour === 23 ? addDays_(date, 1) : date;
    L.push('BEGIN:VEVENT', 'UID:' + uidEv + '@adoracja-bochnia', 'DTSTAMP:' + stamp,
      'DTSTART;TZID=Europe/Warsaw:' + loc(date, hour), 'DTEND;TZID=Europe/Warsaw:' + loc(end, (hour + 1) % 24),
      'SUMMARY:Adoracja Najświętszego Sakramentu', 'LOCATION:Kaplica Matki Bożej Różańcowej\\, Parafia św. Mikołaja\\, Bochnia',
      'DESCRIPTION:' + desc, ...extra,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Za godzinę adoracja', 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT');
  };
  if (ok) {
    const m = mine_(uid), today = today_();
    m.standing.forEach(x => {
      let d = today; while (dowOf_(d) !== x.day) d = addDays_(d, 1);
      ev('stala-' + x.id, d, x.hour, ['RRULE:FREQ=WEEKLY'].concat(x.skips.map(k => 'EXDATE;TZID=Europe/Warsaw:' + loc(k, x.hour))), 'Moja stała godzina adoracji (co tydzień).');
    });
    m.once.forEach(x => ev('jedn-' + x.id, x.date, x.hour, [], 'Mój zapis jednorazowy na adorację.'));
  }
  L.push('END:VCALENDAR');
  return ContentService.createTextOutput(L.join('\r\n') + '\r\n').setMimeType(ContentService.MimeType.ICAL);
}

// publiczny kalendarz pilnych godzin (?view=ics&k=pilne): godziny w najbliższych 7 dniach bez nikogo z kontem,
// jak w zakładce „Pilne godziny adoracji”; kolejne puste godziny łączymy w jeden blok; bez żadnych danych osobowych
const APP_URL = 'https://a-g-cod.github.io/adoracja-zapisy/';
function urgentCalendar_() {
  const loc = (d, h) => d.replace(/-/g, '') + 'T' + ('0' + h).slice(-2) + '0000';
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Adoracja Bochnia//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Adoracja – pilne godziny', 'X-WR-TIMEZONE:Europe/Warsaw', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Warsaw',
    'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
    'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
    'END:VTIMEZONE'];
  const today = today_(), nh = nowHour_();
  week_(today).forEach(d => {
    let h = 0;
    while (h < 24) {
      if (d.declared[h] > 0 || (d.date === today && h < nh)) { h++; continue; }
      const from = h; while (h < 24 && d.declared[h] === 0) h++;
      const n = h - from, end = h === 24 ? addDays_(d.date, 1) : d.date;
      L.push('BEGIN:VEVENT', 'UID:pilne-' + d.date + '-' + from + '-' + n + '@adoracja-bochnia', 'DTSTAMP:' + stamp,
        'DTSTART;TZID=Europe/Warsaw:' + loc(d.date, from), 'DTEND;TZID=Europe/Warsaw:' + loc(end, h % 24),
        'SUMMARY:Pilne: brak osoby na adoracji' + (n > 1 ? ' (' + n + ' godz.)' : ''),
        'LOCATION:Kaplica Matki Bożej Różańcowej\\, Parafia św. Mikołaja\\, Bochnia',
        'DESCRIPTION:Nikt z kontem nie jest zapisany na ' + (n > 1 ? 'te godziny' : 'tę godzinę') + '. Możesz się zapisać: ' + APP_URL + '#pilne',
        'URL:' + APP_URL + '#pilne', 'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
  });
  L.push('END:VCALENDAR');
  return ContentService.createTextOutput(L.join('\r\n') + '\r\n').setMimeType(ContentService.MimeType.ICAL);
}
