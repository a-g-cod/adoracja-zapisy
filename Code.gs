/**
 * @OnlyCurrentDoc
 * Skrypt ma dostęp wyłącznie do tego jednego arkusza – nie do Gmaila, Dysku ani innych plików.
 *
 * Zapisy na Adorację – skrypt arkusza Google (Rozszerzenia → Apps Script).
 * Arkusz "Zapisy" tworzy się sam przy pierwszym zapisie.
 * Koordynator może też po prostu edytować lub usuwać wiersze w arkuszu.
 */
const SHEET = 'Zapisy';
const DAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
const HEADER = ['Data zapisu', 'Dzień', 'Godzina', 'Imię i nazwisko', 'Telefon'];

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(HEADER);
    sh.setFrozenRows(1);
    sh.getRange('C:C').setNumberFormat('@'); // godzina jako tekst
  }
  return sh;
}
const hourLabel_ = h => String(h).padStart(2, '0') + ':00';
const json_ = obj => ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
// tekst wpisany przez użytkownika nie może zostać potraktowany jak formuła
const safe_ = s => /^[=+\-@]/.test(s) ? "'" + s : s;

function counts_() {
  const grid = DAYS.map(() => Array(24).fill(0));
  const rows = sheet_().getDataRange().getDisplayValues().slice(1);
  rows.forEach(r => {
    const d = DAYS.indexOf(String(r[1]).trim());
    const h = parseInt(String(r[2]), 10);
    if (d >= 0 && h >= 0 && h < 24 && String(r[3]).trim()) grid[d][h]++;
  });
  return grid;
}

function doGet() {
  return json_({ ok: true, grid: counts_() });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_request' }); }
  if (req.action !== 'signup') return json_({ ok: false, error: 'unknown_action' });

  const day = Number(req.day), hour = Number(req.hour);
  const name = String(req.name || '').trim(), phone = String(req.phone || '').trim();
  if (!(day >= 0 && day <= 6 && hour >= 0 && hour <= 23) || name.length < 3 || name.length > 80 || phone.length > 20) {
    return json_({ ok: false, error: 'invalid' });
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    sheet_().appendRow([new Date(), DAYS[day], hourLabel_(hour), safe_(name), safe_(phone)]);
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true, grid: counts_() });
}
