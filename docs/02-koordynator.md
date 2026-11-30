# Instrukcja dla koordynatora

Wszystkie dane są w arkuszu Google, do którego dostęp ma tylko koordynator. Strona pokazuje
publicznie wyłącznie liczby osób. Zakładki tworzą się same przy pierwszym użyciu.

## Zakładki arkusza

| Zakładka | Kolumny | Co zawiera |
|---|---|---|
| **Użytkownicy** | ID, Imię i nazwisko, Telefon, E-mail, Data rejestracji, PIN (zaszyfrowany), Sól, Status | konta |
| **Deklaracje stałe** | Data dodania, Dzień, Godzina, Imię i nazwisko, Telefon, Użytkownik ID, ID | stałe godziny co tydzień |
| **Zapisy jednorazowe** | Data zapisu, Data adoracji, Dzień, Godzina, Imię i nazwisko, Telefon, Użytkownik ID, ID | zapisy na konkretny dzień; puste „Użytkownik ID” = zapis bez konta |
| **Odwołania** | Data odwołania, Data adoracji, Godzina, Imię i nazwisko, Deklaracja ID, Użytkownik ID, ID | pojedyncze dni odwołane w deklaracji stałej |
| **Rezygnacje** | Data rezygnacji, Dzień, Godzina, Imię i nazwisko, Użytkownik ID, ID | rezygnacje z deklaracji stałych (do czarnego koloru godzin) |
| **Powiadomienia** | Data dodania, Użytkownik ID, Imię i nazwisko, Przypomnienia, Pilne, Klucz, Adres telefonu (techniczny) | telefony z włączonymi powiadomieniami |

Formaty: **Dzień** to pełna nazwa z wielkiej litery (`Poniedziałek` … `Niedziela`),
**Godzina** to początek godziny w postaci `HH:00` (np. `07:00`), daty `RRRR-MM-DD`.
Wszystkie komórki są tekstem.

## Kolory osób (zakładka Użytkownicy)

Kolumna **Status** i kolor całego wiersza:

| Kolor | Znaczenie |
|---|---|
| 🟧 pomarańczowy | ma deklarację stałą i odwołał co najmniej jeden nadchodzący termin |
| 🟩 zielony | ma deklarację stałą albo nadchodzący zapis jednorazowy z kontem |
| ⬛ czarny | zrezygnował ze stałej deklaracji i nie ma teraz żadnego zapisu |
| 🟥 czerwony | ma konto, ale żadnego zapisu |

Pierwszeństwo: pomarańczowy, zielony, czarny, czerwony. Status zmienia się po każdej akcji danej
osoby w aplikacji i raz dziennie dla wszystkich (gdy działa wyzwalacz powiadomień). Po ręcznych
zmianach w arkuszu można odświeżyć wszystkich naraz: w Apps Script wybierz funkcję
`odswiezStatusy` i kliknij **Uruchom**.

W zakładce **Zapisy jednorazowe** wiersze osób bez konta są żółte, a z kontem zielone.

## Kolory godzin (to, co widzą wszyscy)

Zielony: jest osoba z deklaracją. Żółty: tylko osoby bez rejestracji. Pomarańczowy: nikogo,
stały uczestnik odwołał ten dzień. Czarny: nikogo, ktoś zrezygnował ze stałej godziny w ciągu
ostatnich 28 dni. Czerwony: nikogo. Gdy pasuje i pomarańczowy, i czarny, wygrywa czarny.
Pełny opis: [docs/04-techniczna.md](04-techniczna.md#konwencja-kolorów).

## Typowe czynności

**Usunąć osobę z godziny.** Usuń jej wiersz w „Deklaracjach stałych” albo w „Zapisach jednorazowych”.

**Przenieść osobę na inną godzinę.** Zmień w jej wierszu komórki **Dzień** / **Godzina**
(albo **Data adoracji** dla zapisu jednorazowego). Zachowaj format, np. `Środa` i `15:00`.

**Dopisać osobę z papierowej listy.**
- Na stałe: nowy wiersz w „Deklaracjach stałych” z wypełnionymi kolumnami Dzień, Godzina, Imię i nazwisko (Telefon opcjonalnie). Kolumny „Użytkownik ID” i „ID” można zostawić puste, ale wtedy ta osoba nie może sama odwoływać dni w aplikacji. Jeśli osoba ma konto, wpisz jej ID z zakładki Użytkownicy.
- Jednorazowo: wiersz w „Zapisach jednorazowych” z Datą adoracji, Dniem, Godziną i Imieniem i nazwiskiem.

**Odwołać komuś jeden dzień albo cofnąć odwołanie.** Najprościej poprosić tę osobę, żeby zrobiła
to w aplikacji. Ręcznie: dodaj albo usuń wiersz w „Odwołaniach” z poprawnym **Deklaracja ID**.

**Zapomniany PIN.** Usuń wiersz osoby w „Użytkownikach” i poproś ją o ponowne założenie konta tym
samym numerem. Potem przepisz jej nowe **ID** do kolumny „Użytkownik ID” w jej deklaracjach,
żeby nadal mogła nimi zarządzać.

**Zmiana imienia lub e-maila.** Edytuj komórkę w „Użytkownikach”.

**Wydruk na tablicę.** W belce **Adoracja jednorazowa** albo **Adoracja stała** rozwiń
**Harmonogram** i naciśnij **Drukuj harmonogram (A4)**. Wydruk jest w odcieniach szarości.

## Czego nie zmieniać

- Nazw zakładek i kolejności kolumn.
- Kolumn **ID**, **Użytkownik ID**, **Deklaracja ID**, **PIN (zaszyfrowany)**, **Sól** (poza opisanymi wyżej sytuacjami).
- Zakładki **Powiadomienia** (aplikacja sama ją utrzymuje; usunięcie wiersza wyłącza powiadomienia na tym telefonie).

Dobra praktyka: ręczne zmiany rób spokojnie, wiersz po wierszu. Skrypt przy zapisach blokuje
równoczesny dostęp, ale nie widzi ręcznej edycji, która trwa w tej samej sekundzie.

## Kopia zapasowa

Google przechowuje historię wersji arkusza (**Plik → Historia wersji**). Raz na jakiś czas warto
zrobić kopię: **Plik → Utwórz kopię**.
