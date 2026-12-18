# Integracja publikacji ogłoszeń z wyszukiwaniem

25 listopada 2026. Zakres: utworzenie szkicu w panelu wykonawcy, zapis konfiguracji, publikacja, widoczność po wyszukiwaniu ze strony głównej oraz wycofanie do szkicu. Zgodnie z ustaleniem z użytkownikiem zachowano układ, style, teksty i ekrany. Zmieniono zachowanie istniejących elementów.

## Odtworzenie problemu

Użytkownik doprecyzował, że nie dało się wybrać opcji „Opublikuj”. W bieżącej lokalnej wersji przycisk był dostępny dla szkicu, także po zapisaniu i odświeżeniu bez dalszej edycji pól. Potwierdzono jednak dwa problemy:

1. Nieudana publikacja umieszczała komunikat na dole wewnętrznego przewijanego formularza. Kliknięcie górnego przycisku mogło pozornie nic nie robić, ponieważ powód odmowy pozostawał poza widocznym obszarem.
2. Tablica otwarta przed publikacją przechowywała poprzednie wyniki. Powrót z panelu wykonawcy nie pokazywał nowej oferty ani nie usuwał wycofanej. Ręczne przeładowanie działało.

Stan początkowego testu przeglądarkowego: komunikat widoczny — false; odświeżenie po publikacji, wycofaniu i ponownej publikacji — false; cykl statusów w API — poprawny. Po naprawie wszystkie pięć kontroli zakończyło się powodzeniem.

## Zmiany

- Formularz przewija istniejący komunikat błędu do widocznego obszaru. Działa to także przy ponowieniu próby z tym samym błędem walidacji.
- Tablica pobiera aktualny stan przy otwarciu oraz po odzyskaniu aktywności karty/okna. Jednoczesne zdarzenia odświeżenia są łączone w jednej klatce, a nasłuchiwanie jest sprzątane po opuszczeniu widoku.
- Odświeżenie zachowuje adres wyszukiwania oraz istniejący stan filtrów i sortowania; mechanizm nie dodaje nowych ekranów ani kontrolek.

Nie zmieniano reguł statusów ani nie publikowano wcześniej zapisanych ofert użytkownika. Odczyt lokalnej bazy wykazał dwa szkice bez zaakceptowanego standardu oraz miejscowości działalności. Są to warunki wymagane do publikacji; ich wartości pozostawiono bez zmian. Nie stwierdzono niezgodności między statusem tych usług a publiczną widocznością.

## Weryfikacja

- Kontrola typów aplikacji wykonawcy i klienta — powodzenie.
- 32 testy ofert, cen, konfiguracji, uprawnień, konfliktów wersji, kategorii, miejscowości oraz limitów obsady — powodzenie.
- `scripts/verify-publication-ui.cjs` — rzeczywiste utworzenie przez formularz, zapis szkicu, odczyt po odświeżeniu, dostępność przycisku publikacji, widoczny błąd, publikacja, zapis opublikowanej oferty jako szkicu, ponowna publikacja i odrzucenie nieaktualnego zapisu. Sprawdza wyszukiwanie ze strony głównej, odświeżenie już otwartej tablicy, przekazanie metrażu do profilu, brak duplikatów oraz niedostępność wycofanej oferty i jej wyceny. Brak błędów JavaScript. Wyniki: `tmp/publication-ui-integration.json`.
- `scripts/verify-catalogue-search.cjs` — zgodność API i odczytu awaryjnego bazy, izolacja kategorii i miejscowości, pusty wynik przy braku dopasowania, wyszukiwanie ze strony głównej, zmiana filtrów, stronicowanie, ponowne otwarcie, historia przeglądarki i przejście do oferty. Wyniki: `tmp/k01-integration.json`.
- `scripts/verify-publication.cjs` — publikacja, wycena, rezerwacja klienta i pojawienie się zlecenia w panelu wykonawcy, zachowanie historycznej ceny i obsady, wycofanie, ponowna publikacja i konflikty wersji — powodzenie. Ten przebieg wykonano przed zmianami; nie zmieniano kodu API.

Testy korzystają z osobnych kont i ofert. Dane testowe usunięto po zakończeniu. Sprawdzenia wykonano lokalnie na portach 3000, 3001 i 4000. Nie wdrażano zmiany na zewnętrzny serwer.

`npm run verify:publication-ui` uruchamia test pełnego cyklu przy działających lokalnych aplikacjach i bazie PostgreSQL na porcie 55432.
