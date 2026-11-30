# Opis techniczny

## Architektura

| Warstwa | Technologia | Plik |
|---|---|---|
| Interfejs | statyczny HTML + CSS + JavaScript (bez bibliotek, bez budowania), czcionka Lexend z Google Fonts | `index.html` |
| Aplikacja instalowana | PWA: manifest, service worker | `manifest.webmanifest`, `sw.js`, `icons/` |
| Serwer | Google Apps Script jako aplikacja internetowa (`doGet` / `doPost`) | `Code.gs` |
| Baza danych | arkusz Google, jedna zakładka na rodzaj danych | (arkusz koordynatora) |
| Powiadomienia | Web Push (VAPID, ES256) bez Firebase; wyzwalacz co 15 minut | `Code.gs`, `sw.js` |
| Hosting | GitHub Pages, gałąź `main` | — |

### Przepływ danych

- **Odczyt**: `GET <exec>?view=week&start=RRRR-MM-DD` (7 dni od daty) oraz `GET <exec>` (siatka deklaracji stałych). Zwracane są tylko liczby.
- **Zapis**: `POST <exec>` z treścią JSON i nagłówkiem `Content-Type: text/plain` (bez zapytania wstępnego CORS, którego Apps Script nie obsługuje).
- Każdy `POST` jest wykonywany pod blokadą `LockService.getScriptLock()` (czekanie do 15 s), więc równoczesne zapisy są kolejkowane i każdy czyta arkusz od nowa.

## API

Każda odpowiedź: `{"ok": true, …}` albo `{"ok": false, "error": "<kod>"}`.

### GET

| Parametry | Odpowiedź |
|---|---|
| `view=week&start=D` | `days[7]`: `{date, dow, counts[24], declared[24], skipped[24], withdrawn[24]}`, `today`, `hour` |
| (brak) | `grid[7][24]`: liczba deklaracji stałych, `gone[7][24]`: rezygnacje z ostatnich 28 dni |
| `view=pushkey` | `key`: publiczny klucz VAPID |
| `view=inbox&k=<sha256(endpoint)>` | `messages`: treści powiadomień dla tego telefonu (z ostatnich 6 godzin) |
| `view=pushcheck` | diagnostyka podpisu VAPID |
| `view=ics&k=<klucz>` | plik kalendarza (text/calendar) z terminami osoby: stałe jako `RRULE:FREQ=WEEKLY` z `EXDATE` dla odwołanych dni, jednorazowe pojedynczo; bez danych osobowych |

Znaczenie pól dnia:
- `counts[h]`: wszystkie osoby (stałe bez odwołanych + jednorazowe z kontem i bez),
- `declared[h]`: tylko osoby z kontem (stałe bez odwołanych + jednorazowe z kontem),
- `skipped[h]`: odwołane tego dnia stałe terminy,
- `withdrawn[h]`: rezygnacje ze stałej deklaracji w tej godzinie i dniu tygodnia, nie starsze niż 28 dni względem tej daty.

`dow`: 0 = poniedziałek … 6 = niedziela.

### POST (`action`)

| Akcja | Pola | Wymaga konta | Skutek |
|---|---|---|---|
| `register` | name, phone, email?, pin | — | nowe konto; zwraca `token`, `user`, `mine` |
| `login` | phone, pin | — | `token`, `user`, `mine`; 5 błędów = blokada na 15 min |
| `me` | token | tak | aktualne dane i terminy |
| `once` | date, hour, token? lub name, phone? | nie | zapis jednorazowy; na własny odwołany stały termin: przywrócenie (`restored: true`); gość dostaje `id` zapisu |
| `claim` | token, items[{date, hour, name, id?}] | tak | przeniesienie zapisów bez konta z tego urządzenia do konta: po `id` albo (starsze, bez `id`) po imieniu i nazwisku równym nazwie konta i tym samym lub pustym telefonie; zwraca `claimed`, `done`, `mine` |
| `declare` | token, day, hour | tak | deklaracja stała |
| `cancelOnce` | token, id | tak | usunięcie własnego zapisu jednorazowego |
| `skip` / `unskip` | token, id, date | tak | odwołanie / przywrócenie jednego dnia deklaracji |
| `undeclare` | token, id | tak | rezygnacja; wpis do „Rezygnacje” |
| `calKey` | token, reset? | tak | prywatny klucz subskrypcji kalendarza: `<ID>.<HMAC(ID:cal:wersja, SECRET)>`; `reset` podnosi wersję (`calv_<ID>` we Właściwościach skryptu), więc stary adres przestaje działać (interfejs obecnie tego nie używa; koordynator może unieważnić adres, zmieniając `calv_<ID>`) |
| `pushSave` / `pushGet` / `pushTest` | token, endpoint, reminders?, urgent? | tak | ustawienia i test powiadomień |

Kody błędów: `invalid`, `auth`, `bad_login`, `locked`, `phone_exists`, `duplicate`, `already_standing`,
`past`, `too_far` (ponad 62 dni), `anon_too_far` (bez konta ponad 6 dni do przodu), `not_found`,
`bad_endpoint`, `push_failed:<kod serwera powiadomień>`, `unknown_action`, `server`.
Interfejs tłumaczy je na komunikaty po polsku.

## Model danych

Zakładki i kolumny: [instrukcja koordynatora](02-koordynator.md#zakładki-arkusza).
Indeksy kolumn w `Code.gs`: `U` (Użytkownicy), `S` (Deklaracje stałe), `O` (Zapisy jednorazowe),
`K` (Odwołania), `G` (Rezygnacje), `P` (Powiadomienia).

- Identyfikatory: 10 znaków z UUID.
- Wszystkie komórki są tekstem (`@`). Tekst wpisany przez użytkownika zaczynający się od `= + - @` jest poprzedzany apostrofem (ochrona przed formułami).
- Stara zakładka „Zapisy” z wersji 1 jest przy pierwszym uruchomieniu przemianowywana na „Deklaracje stałe”.

## Konwencja kolorów

Ustalona z koordynatorem 28.11.2026.

**Godziny** (belki Pilne godziny adoracji i Adoracja jednorazowa), funkcja `uLevel` w `index.html`:

| Kolejność | Warunek | Kolor | Klasa CSS |
|---|---|---|---|
| 1 | `declared > 0` | zielony | `ok` |
| 2 | `counts > 0` (same osoby bez konta) | żółty | `one` |
| 3 | nikogo i `withdrawn > 0` | czarny | `gone` |
| 4 | nikogo i `skipped > 0` | pomarańczowy | `skip` |
| 5 | nikogo | czerwony | `empty` |

**Adoracja stała** (`sLevel`): zielony (jest deklaracja), czarny (rezygnacja w ciągu 28 dni), czerwony.

**Belki**: Pilne czerwona; Zapis jednorazowy żółta dla gościa, zielona po zalogowaniu; Deklaracja stała i Konto zielone.

**Przyciski akcji** (klasy `.btn.go/.guest/.skip/.gone/.red`):

| Kolor | Akcje |
|---|---|
| zielony | logowanie, rejestracja, deklaracja stała, zapis jednorazowy z kontem, przywrócenie dnia |
| żółty | zapis jednorazowy bez konta |
| pomarańczowy | odwołanie jednego dnia deklaracji stałej |
| czarny | rezygnacja z deklaracji stałej |
| czerwony | odwołanie własnego zapisu jednorazowego |
| granatowy (neutralny) | Anuluj, Wyloguj, Drukuj, Wstecz/Dalej, Pokaż/Zwiń |

**Osoby** (kolumna Status, `statusOf_` w `Code.gs`): pomarańczowy > zielony > czarny > czerwony
(opis w [instrukcji koordynatora](02-koordynator.md#kolory-osób-zakładka-użytkownicy)).

Kolory zdefiniowane są jako zmienne CSS na `:root` (`--sw-ok`, `--sw-one`, `--sw-skip`, `--sw-gone`,
`--sw-empty` dla pól tabeli i legendy) z osobnym zestawem dla trybu ciemnego.
Wydruk A4 używa odcieni szarości.

## Interfejs (`index.html`)

- **Tryby** (`state.mode`): `urgent`, `once`, `standing`, `account`. Adres strony ma kotwicę `#pilne`, `#jednorazowy`, `#staly`, `#konto`.
- **Belki**: `.bar` z przyciskiem `.mode` i `.bar-body`; `setMode()` → `placeView()` przenosi właściwy widok do otwartej belki.
- **Historia**: zmiana trybu i otwarcie okna dodają wpis `history.pushState`, więc przycisk Wstecz zamyka okno, potem wraca do poprzedniej belki.
- **Czas**: liczony w strefie `Europe/Warsaw` (`nowPl()`), minione godziny są ukryte na listach i wyłączone w tabelach.
- **Zapisy gościa**: `localStorage["adoracja.guest"]` = `[{date, hour, name, id}]`; przycisk „Przenieś do mojego konta” (`claimGuest()`) wysyła `claim` i usuwa przeniesione.
- **Sesja**: `localStorage["adoracja.session"]` = `{token, user}`. Stan kafli: `adoracja.freeOpen`, `adoracja.weekOpen`, `adoracja.uFreeOpen`, `adoracja.uWeekOpen`.
- **Tryb demonstracyjny**: gdy `CONFIG.sheetUrl` jest pusty, obiekt `demo` odtwarza logikę serwera w pamięci przeglądarki (z przykładowymi danymi, także pomarańczową i czarną godziną).
- **Pilne** wczytują się dopiero po rozwinięciu belki, żeby start strony był szybki.
- Nagłówek tabeli (`thead th`) jest `position: sticky`; belka ma `overflow: clip` (a nie `hidden`), żeby to działało.

## PWA i service worker (`sw.js`)

- Pliki strony: najpierw sieć, pamięć podręczna (`adoracja-v2`) tylko bez internetu. Danych z arkusza nie zapisuje się na telefonie.
- Rejestracja: `sw.js?api=<adres exec>`, żeby service worker znał adres skryptu.
- Powiadomienie: serwer wysyła puste „puknięcie” Web Push. Service worker pobiera treść z `?view=inbox&k=sha256(endpoint)`, pomija już pokazane (lista w pamięci `adoracja-push`) i wyświetla. Kliknięcie otwiera stronę pod adresem z wiadomości (np. `#pilne`).

## Powiadomienia (`Code.gs`)

- **Podpis VAPID** (ES256 na krzywej P-256) jest napisany w czystym JavaScript (BigInt, deterministyczne `k` wg RFC 6979), bo Apps Script nie ma tej kryptografii. JWT jest pamiętany przez 6 godzin.
- Dozwolone serwery powiadomień (`PUSH_HOSTS`): Google (FCM), Apple, Mozilla, Microsoft.
- Treść leży w `CacheService` (do 10 wiadomości, 6 godzin) pod kluczem `inbox_<sha256(endpoint)>`. Google ani Apple nie widzą treści.
- **`powiadomienia()`** (wyzwalacz co 15 min) → `tick_(teraz)`:
  1. 19:00–22:00: przypomnienie o jutrzejszych terminach, raz na osobę,
  2. przypomnienie o terminach zaczynających się w ciągu najbliższych 60 minut, raz na termin (zapamiętane we właściwości `remSent`, więc obejmuje też zapisy zrobione w ostatniej chwili),
  3. pilne: godziny w ciągu 48 h, które przy poprzednim uruchomieniu były obsadzone, a teraz nie są (porównanie z `urgentCovered`); 7:00–21:00, limit 3 dziennie na telefon (`urgentCaps`); bez osoby, która sama odwołała,
  4. raz dziennie odświeżenie statusów osób.
- Odpowiedź 404/410 od serwera powiadomień usuwa wpis telefonu.

## Bezpieczeństwo i prywatność

- Publicznie dostępne są wyłącznie liczby osób na godzinę. Imiona, telefony i e-maile są tylko w arkuszu.
- PIN: przechowywany jako `SHA-256(sól + ":" + PIN)` z losową solą na osobę.
- Token sesji: `<ID użytkownika>.<HMAC-SHA256(ID, SECRET)>`. `SECRET` jest losowany raz i trzymany we Właściwościach skryptu. Zmiana `SECRET` wylogowuje wszystkich.
- Blokada logowania: 5 błędnych prób na numer → 15 minut (`CacheService`).
- Zapis bez konta: najwyżej 6 dni do przodu, nie można go odwołać z aplikacji (ochrona przed odwoływaniem cudzych zapisów).
- Skrypt ma `@OnlyCurrentDoc` i dostęp tylko do jednego arkusza.

## Testy

Logika serwera jest testowana w Node.js na atrapie Google Apps Script (arkusze w pamięci,
`Utilities`, `UrlFetchApp`, wyzwalacze), a interfejs w Playwright (Chromium, emulacja telefonu Pixel 7
i iPhone SE). Sprawdzane są m.in.:
- zapisy, logowanie, odwołania, przywracanie, rezygnacje i statusy osób,
- liczenie `counts / declared / skipped / withdrawn`,
- podpis VAPID weryfikowany przez `crypto` Node.js,
- harmonogram przypomnień i pilnych powiadomień (także zapis w ostatniej chwili),
- przycisk Wstecz, brak przewijania w poziomie na ekranach od 320 px, przyklejony nagłówek tabeli.

Skrypty testowe nie są częścią strony i nie są publikowane w tym repozytorium.
