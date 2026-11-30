# Wdrożenie i administracja

## 1. Arkusz i skrypt (Google Apps Script)

1. Utwórz arkusz Google (najlepiej na koncie parafii albo koordynatora).
2. **Rozszerzenia → Apps Script**. Usuń przykładowy kod, wklej całość `Code.gs`, zapisz (ikona dyskietki).
3. **Wdróż → Nowe wdrożenie** → typ **Aplikacja internetowa**:
   - Opis: dowolny, np. data,
   - **Wykonaj jako: Ja**,
   - **Kto ma dostęp: Każdy** (bez logowania; inaczej strona nie pobierze danych).
4. Przy pierwszym wdrożeniu Google poprosi o zgodę (dostęp do tego arkusza, połączenia zewnętrzne do usług powiadomień, wyzwalacze). Zaakceptuj.
5. Skopiuj adres kończący się na `/exec`.

Skrypt ma adnotację `@OnlyCurrentDoc`: widzi tylko ten jeden arkusz, nie Gmaila ani Dysku.

### Każda zmiana `Code.gs`

Samo zapisanie kodu **nie wystarcza**. Trzeba wydać nową wersję tego samego wdrożenia,
żeby adres `/exec` się nie zmienił:

**Wdróż → Zarządzaj wdrożeniami → ołówek (Edytuj) → Wersja: Nowa wersja → Wdróż.**

„Nowe wdrożenie” zamiast tego utworzyłoby **nowy adres** i trzeba by go wpisać w `index.html`.

### Sprawdzenie, czy skrypt działa

Otwórz w przeglądarce `<adres /exec>?view=week`. Powinien pojawić się tekst JSON zaczynający się od `{"ok":true,"days":[…`.
Każdy dzień ma pola `counts`, `declared`, `skipped`, `withdrawn`. Jeśli brakuje dwóch ostatnich,
wdrożona jest starsza wersja skryptu.

## 2. Strona (GitHub Pages)

1. W `index.html` ustaw adres skryptu:
   ```js
   const CONFIG = { sheetUrl: "https://script.google.com/macros/s/…/exec" };
   ```
   Pusty `sheetUrl` włącza **tryb demonstracyjny**: przykładowe liczby, dane tylko w pamięci karty przeglądarki.
2. Repozytorium → **Settings → Pages** → Source: **Deploy from a branch**, gałąź `main`, katalog `/ (root)`.
3. Po minucie lub dwóch strona jest pod `https://<konto>.github.io/<repozytorium>/`.

Gałąź `v2` jest kopią `main` (historyczna gałąź robocza wersji 2). Publikowana jest `main`.

### Aktualizacje strony

Zmiana `index.html` w gałęzi `main` publikuje się sama. Telefony z zainstalowaną aplikacją
pobierają nową wersję przy następnym otwarciu z internetem (service worker najpierw sięga do sieci).
Jeśli strona wygląda po staremu, wystarczy ją odświeżyć.

## 3. Powiadomienia (Web Push bez Firebase)

Nic nie trzeba konfigurować ręcznie:

- Klucze VAPID tworzą się same przy pierwszym użyciu i są zapisane we **Właściwościach skryptu** (`VAPID_D`, `VAPID_PUB`). **Nie usuwaj ich.** Nowe klucze unieważnią wszystkie włączone powiadomienia.
- Wyzwalacz czasowy `powiadomienia` (co 15 minut) instaluje się sam, gdy ktoś pierwszy raz włączy powiadomienia.

Sprawdzenie w Apps Script:

- **Wyzwalacze** (ikona budzika): powinna być funkcja `powiadomienia`, „Na podstawie czasu”, co 15 minut.
- **Wykonania**: kolejne uruchomienia `powiadomienia` co 15 minut, ze stanem „Ukończono”.

Jeśli wyzwalacza nie ma albo pojawia się błąd uprawnień (np. `UrlFetchApp.fetch`), wybierz w edytorze
funkcję `wlaczPowiadomienia` i kliknij **Uruchom**. Odtworzy wyzwalacz i poprosi o brakujące zgody.

Diagnostyka podpisu: `<adres /exec>?view=pushcheck` powinien zwrócić `{"ok":true,"auth":"vapid t=…"}`.

Harmonogram wysyłek (stałe na początku sekcji powiadomień w `Code.gs`):

| Stała | Wartość | Znaczenie |
|---|---|---|
| `EVENING_HOUR` | 19 | przypomnienie dzień wcześniej, między 19:00 a 22:00 |
| (stałe w kodzie) | 60 min | przypomnienie przed godziną, także dla zapisów zrobionych w ostatniej chwili |
| `URGENT_WINDOW_H` | 48 | pilne: luki w najbliższych 48 godzinach |
| `URGENT_FROM`, `URGENT_TO` | 7, 21 | pilne wysyłane tylko między 7:00 a 21:00 |
| `URGENT_DAILY_MAX` | 3 | najwyżej 3 pilne dziennie na telefon |

## 4. Własna domena (opcjonalnie)

GitHub Pages obsługuje własną domenę za darmo, razem z HTTPS. Płaci się tylko rejestratorowi domeny.

1. Kup domenę albo użyj subdomeny domeny parafii, np. `adoracja.<domena-parafii>.pl`.
2. U rejestratora dodaj rekord DNS:
   - subdomena: `CNAME` → `a-g-cod.github.io`,
   - domena główna: rekordy `A` na adresy GitHub Pages (lista w dokumentacji GitHub).
3. **Settings → Pages → Custom domain**: wpisz domenę, po weryfikacji zaznacz **Enforce HTTPS**.
4. W `Code.gs` zmień `PUSH_SUBJECT` na nowy adres strony i wdroż nową wersję.

**Uwaga:** zainstalowana aplikacja, zalogowanie i powiadomienia są przypisane do adresu strony.
Po zmianie adresu użytkownicy muszą zainstalować aplikację, zalogować się i włączyć powiadomienia od nowa.
Najlepiej zmienić adres przed ogłoszeniem aplikacji w parafii.

## 5. Rozwiązywanie problemów

| Objaw | Przyczyna i rozwiązanie |
|---|---|
| „Nie udało się wczytać harmonogramu” | skrypt niedostępny: sprawdź `?view=week`; dostęp wdrożenia musi być „Każdy” |
| Zmiana w `Code.gs` nie działa | nie wydano nowej wersji wdrożenia (patrz punkt 1) |
| Nie przychodzą powiadomienia | sprawdź Wyzwalacze i Wykonania; uruchom `wlaczPowiadomienia`; w aplikacji „Wyślij próbne powiadomienie”; na iPhonie tylko w zainstalowanej aplikacji |
| „Nie udało się wysłać próbnego powiadomienia” z kodem | kod w komunikacie pochodzi z serwera powiadomień; 401/403 = problem z kluczami lub zgodami (uruchom `wlaczPowiadomienia`), 404/410 = telefon wyrejestrował powiadomienia (wyłącz i włącz ponownie) |
| Kolory osób nieaktualne po ręcznych zmianach | uruchom `odswiezStatusy` |
| Ktoś nie może się zalogować | 5 błędnych PIN-ów blokuje numer na 15 minut; zapomniany PIN: [instrukcja koordynatora](02-koordynator.md) |

## 6. Limity Google (darmowe konto)

- Około 30 równoczesnych wykonań skryptu; zapisy są kolejkowane blokadą (do 15 s oczekiwania).
- Wyzwalacze: łącznie 90 minut pracy dziennie; powiadomienia zużywają kilka minut.
- Połączenia zewnętrzne (`UrlFetchApp`): 20 000 dziennie.

Przy jednej parafii (około 200 osób) zapas jest bardzo duży.
