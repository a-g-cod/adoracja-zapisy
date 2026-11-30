# Zapisy na Adorację

Aplikacja do zapisów na całodobową Adorację Najświętszego Sakramentu  
**Parafia św. Mikołaja w Bochni · Kaplica Matki Bożej Różańcowej**

- Strona: <https://a-g-cod.github.io/adoracja-zapisy/>
- Działa w przeglądarce i jako aplikacja instalowana na telefonie (PWA), z powiadomieniami.
- Zastępuje papierową listę w kaplicy. Przeznaczona dla około 200 osób, także starszych, więc ma duże przyciski i proste słownictwo.

## Co potrafi

| Rodzaj zapisu | Konto | Co można potem zrobić |
|---|---|---|
| **Zapis jednorazowy bez konta** | nie | nic (odwołanie tylko przez koordynatora); najwyżej 7 dni do przodu |
| **Zapis jednorazowy z kontem** | tak | odwołać samemu; do 8 tygodni do przodu |
| **Deklaracja stała** (co tydzień ta sama godzina) | tak | odwołać pojedynczy dzień, przywrócić go albo zrezygnować z deklaracji |

Konto to numer telefonu i 4-cyfrowy PIN, bez SMS-ów i haseł.

Publicznie widać tylko **liczbę osób** w każdej godzinie. Imiona, nazwiska i telefony są
wyłącznie w prywatnym arkuszu Google koordynatora.

## Jak to jest zbudowane (w skrócie)

```
Telefon / komputer  ──►  GitHub Pages (index.html, sw.js, manifest, ikony)
        │
        └──  zapytania  ──►  Google Apps Script (Code.gs)  ──►  Arkusz Google (dane)
                                     │
                                     └── co 15 min: przypomnienia i pilne powiadomienia (Web Push)
```

- **Strona**: jeden plik `index.html` (HTML, CSS i JavaScript, bez bibliotek i bez budowania).
- **Baza danych**: arkusz Google; skrypt `Code.gs` udostępnia go jako proste API.
- **Powiadomienia**: Web Push bez Firebase; treść powiadomienia telefon pobiera z arkusza.

## Pliki w repozytorium

| Plik | Do czego służy |
|---|---|
| `index.html` | cała aplikacja; adres skryptu arkusza jest w `CONFIG.sheetUrl` (pusty = tryb demonstracyjny) |
| `Code.gs` | skrypt arkusza Google (Rozszerzenia → Apps Script) |
| `sw.js` | service worker: działanie bez internetu i odbieranie powiadomień |
| `manifest.webmanifest` | opis aplikacji do instalacji na telefonie (nazwa, ikony, skróty) |
| `icons/` | ikony aplikacji |
| `docs/` | dokumentacja |

## Dokumentacja

1. [Instrukcja dla osób adorujących](docs/01-uzytkownik.md)
2. [Instrukcja dla koordynatora](docs/02-koordynator.md): arkusz, kolory, statusy osób, ręczne zmiany
3. [Wdrożenie i administracja](docs/03-wdrozenie.md): Apps Script, GitHub Pages, powiadomienia, domena, rozwiązywanie problemów
4. [Opis techniczny](docs/04-techniczna.md): architektura, API, model danych, konwencja kolorów, bezpieczeństwo, limity
5. [Historia i decyzje projektowe](docs/05-historia.md)

## Szybki start (dla administratora)

1. Utwórz arkusz Google, otwórz **Rozszerzenia → Apps Script**, wklej `Code.gs`, zapisz.
2. **Wdróż → Nowe wdrożenie → Aplikacja internetowa**, „Wykonaj jako: ja”, „Kto ma dostęp: Każdy”. Skopiuj adres `/exec`.
3. Wpisz ten adres w `index.html` w `CONFIG.sheetUrl` i opublikuj repozytorium przez GitHub Pages (gałąź `main`, katalog główny).
4. Szczegóły i każda późniejsza zmiana skryptu: [docs/03-wdrozenie.md](docs/03-wdrozenie.md).
