# Historia i decyzje projektowe

## Najważniejsze decyzje

| Decyzja | Dlaczego |
|---|---|
| Arkusz Google zamiast bazy danych (np. Supabase) | koordynator zna arkusz, może sam poprawiać dane, nic nie kosztuje |
| GitHub Pages zamiast serwera | darmowy hosting, HTTPS, publikacja jednym zapisem pliku |
| Logowanie: telefon + 4-cyfrowy PIN, bez SMS i haseł | proste dla starszych osób, bez kosztów SMS |
| Publicznie tylko liczby osób, bez nazwisk | prywatność; nazwiska widzi tylko koordynator |
| Zapis bez konta tylko na 7 dni i bez samodzielnego odwołania | najprostsza droga dla jednorazowych gości, a jednocześnie nikt nie odwoła cudzego zapisu |
| Istniejące wpisy z wersji 1 stały się deklaracjami stałymi | lista papierowa to stałe godziny |
| Aplikacja instalowana (PWA) zamiast aplikacji ze sklepu Google Play | bez opłat i publikacji w sklepie, jedna wersja dla Androida i iPhone'a, aktualizacje od razu |
| Powiadomienia Web Push bez Firebase | żadne dane osób nie trafiają do zewnętrznych usług; serwer powiadomień dostaje tylko puste „puknięcie” |
| Konwencja pięciu kolorów (zielony, żółty, pomarańczowy, czarny, czerwony) | koordynator od razu widzi, dlaczego godzina jest pusta i kogo szukać |
| Czarny kolor godziny tylko przez 28 dni po rezygnacji | sygnalizuje świeżą stratę stałego uczestnika, ale nie zostaje na zawsze |
| Odwołanie zapisu jednorazowego na czerwono, a nie na pomarańczowo | nie jest rezygnacją ze stałej deklaracji |

## Przebieg prac

**27.11.2026: wersja 1 i start**
- Strona z tabelą tygodnia, zapis kliknięciem w godzinę, arkusz Google jako baza.
- Strona opublikowana na GitHub Pages.

**27–28.11.2026: wersja 2**
- Konta (telefon + PIN), zapis jednorazowy z kontem i bez, deklaracja stała, odwoływanie pojedynczych dni, rezygnacja.
- Tydzień zawsze od dziś na 7 dni, strzałki między tygodniami.
- Zapis na własną odwołaną godzinę stałą przywraca ją.

**28.11.2026: pilne deklaracje, aplikacja i powiadomienia**
- Belka „Pilne deklaracje”: braki w najbliższych 7 dniach, wybór zapisu jednorazowego albo stałego.
- Minione godziny znikają z list. Przycisk Wstecz porusza się po aplikacji.
- Aplikacja instalowana na telefonie (ikona z monstrancją, skróty, działanie bez internetu).
- Powiadomienia: przypomnienia o własnych godzinach i pilne braki, z datą i godziną w treści.

**28.11.2026: układ i kolory (uwagi koordynatora na stronie demonstracyjnej)**
- Pionowe belki zamiast zakładek; w każdej opis, kafel „Wolne godziny” i kafel „Harmonogram”.
- Konwencja kolorów godzin, belek, przycisków i osób; nowa zakładka „Rezygnacje” i kolumna „Status”.
- Wyraźniejsze kolory w legendzie i tabelach, przyklejony nagłówek z datami, belki i kafle bez liczników.

**30.11.2026**
- Przypomnienie „za godzinę” działa także dla zapisów zrobionych w ostatniej chwili.
- Pełna dokumentacja w katalogu `docs/`.

**30.11.2026: zapis bez konta**
- Po zapisie bez konta okno z terminem, zapamiętanie na telefonie (belka „Moje zapisy”) i plik do kalendarza.
- W oknie zapisu opcjonalny PIN: zapis i założenie konta w jednym kroku (decyzja koordynatora: działanie bez konta rodzi więcej problemów, więc konto ma być jak najłatwiejsze).
- Przycisk „Przenieś do mojego konta” dla zapisów bez konta z tego urządzenia (akcja `claim`); na prośbę koordynatora bez automatycznego przenoszenia.
- Jednakowe nazwy belek: Pilne godziny adoracji, Adoracja jednorazowa, Adoracja stała; Wyloguj się na górze menu.
- Moje konto: sekcja „Subskrybuj w kalendarzu” (prywatny adres kalendarza, odwołane terminy znikają same).
- Wygoda: „Wolne godziny” od razu rozwinięte, mniejszy baner na telefonie, większy i ciemniejszy drobny tekst, „Moje zapisy” dopiero po pierwszym zapisie, krótszy opis PIN-u.
- Nawigacja: pasek u góry z ☰, podpisy pod nazwami belek, w Pilnych zapis i konto w jednym oknie, zwijana legenda, „Zadeklaruj się” w Adoracji stałej.
- Subskrypcja kalendarza zależna od urządzenia: na Androidzie adres do skopiowania z instrukcją (Kalendarz Google w telefonie nie dodaje kalendarzy z adresu, a linki webcal nie działają).

Szczegółowa lista zmian: historia commitów w repozytorium.

## Pomysły na później

- Dodatkowe sprawdzenie ID wiersza przed usunięciem (pełne zabezpieczenie na wypadek ręcznej edycji arkusza w tej samej sekundzie co zapis w aplikacji).
- Własna domena (np. subdomena domeny parafii), najlepiej przed ogłoszeniem aplikacji.
