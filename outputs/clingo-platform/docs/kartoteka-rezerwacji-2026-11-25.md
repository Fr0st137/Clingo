# Klienci z rezerwacji Clingo w kartotece wykonawcy

25 listopada 2026. Naprawa A32 z audytu wykonawcy. Zachowano układ, style, pola i ekrany panelu. Zmieniono zapis danych, powiązanie historii i odświeżanie istniejącej listy.

## Zapis i dopasowanie

- Udana rezerwacja tworzy kartotekę klienta w działalności obsługującej ogłoszenie. Imię lub nazwa, telefon i e-mail pochodzą z kontaktu podanego w rezerwacji. Adres realizacji pozostaje przy zamówieniu; nie zgaduje się podziału tekstowego adresu na pola kartoteki. Uwagi do konkretnego zamówienia pozostają jego uwagami.
- Rezerwacja i powiązanie klienta zapisują się w tej samej transakcji. Nieudany zapis zamówienia wycofuje również utworzenie kartoteki.
- Tożsamość klienta jest zapisywana osobno od edytowalnego e-maila kontaktowego: `provider_clients.platform_email`. Unikalność pary działalność/e-mail platformy i wspólna blokada działalności chronią równoczesne zapisy.
- Każde zamówienie zachowuje `selected_options.providerClientId`. Wszystkie sesje projektu wskazują tę samą kartotekę. Edycja nazwy, telefonu, notatek lub e-maila kontaktowego nie przenosi ani nie rozłącza historii.
- Jednoznaczny istniejący kontakt ręczny z tym samym e-mailem jest dopasowywany. Jego nazwa, notatki, adres i wpisany telefon pozostają zachowane; brakujący telefon może zostać uzupełniony przy pierwszym powiązaniu. Kolejne rezerwacje zachowują dane zmienione przez wykonawcę.
- Wcześniejsze odrębne wpisy o tym samym e-mailu są wieloznaczne. Pozostają osobne; dla platformy powstaje jedna dedykowana kartoteka. Dopasowanie nie opiera się na wspólnym nazwisku ani telefonie.
- Ręczne dodanie kontaktu z zajętym e-mailem jest odrzucane istniejącym komunikatem walidacji. Puste e-maile są dozwolone. Kontakty różnych działalności pozostają oddzielne.

## Odczyt i historia

Istniejący widok kartoteki dopasowuje zlecenia przede wszystkim po trwałym identyfikatorze. E-mail służy jako zgodność wsteczna tylko dla starszych, jeszcze niepowiązanych rezerwacji. Zmiana e-maila innego kontaktu nie kopiuje do niego historii już powiązanego klienta.

Lista klientów odświeża się co 15 sekund i po powrocie do okna. Otwarte niezapisane formularze zachowują dotychczasową ochronę przed odświeżaniem w tle. Istniejąca etykieta „Klient z Clingo”, statystyki i zakładki zamówień korzystają z poprawnego powiązania.

## Weryfikacja

- Kompilacja API i kontrola typów panelu — powodzenie.
- 41 testów jednostkowych i regresyjnych: klient, tożsamość, dopasowanie do ręcznego kontaktu, wieloznaczne stare wpisy, historia po zmianie e-maila, uprawnienia, konflikty zapisu, rezerwacje, zdjęcia, dostęp do lokalu oraz zakres uzupełnienia danych.
- `scripts/verify-provider-booking-clients.cjs` — PostgreSQL, rzeczywiste API i Chrome. Sprawdza dwie równoczesne rezerwacje jednej osoby, ponowienie tego samego żądania, dopasowanie ręcznego kontaktu, zachowanie jego danych, dalsze rezerwacje po zmianie e-maila, projekt wielosesyjny, automatyczne odświeżenie otwartej kartoteki, istniejące statystyki i odwołane zlecenie.
- Ten sam przebieg sprawdza izolację działalności i ról, starsze niepowiązane zamówienia, powtórzenie uzupełnienia bez duplikatów, zachowanie cen/terminów/statusów/wersji i pozostałych parametrów zamówień oraz rzeczywisty rollback po błędzie bazy.
- Wyniki: `tmp/provider-booking-clients-integration.json`. Konta i rezerwacje testowe usunięto po zakończeniu.

## Migracja i uruchamianie

`apps/api/src/database/migrations/20261125-provider-booking-clients.sql` dodaje opcjonalną tożsamość platformy w kartotece oraz unikalny indeks. Należy zastosować tę migrację przed uruchomieniem nowej wersji API na środowiskach bez synchronizacji schematu.

`node scripts/migrate-provider-booking-clients.cjs` stosuje schemat i uzupełnia wcześniejsze rezerwacje należące do znanych działalności. Przed zmianą danych danej działalności zapisuje lokalną kopię kartotek i zamówień w `tmp/backups`. Powiązanie nie zmienia wersji ani treści biznesowej zamówienia. Ponowne uruchomienie pomija poprawnie powiązane dane.

Migrację zastosowano lokalnie. W momencie pierwszego uruchomienia nie było wcześniejszych rezerwacji kwalifikujących się do uzupełnienia. Mechanizm sprawdzono następnie na odrębnych danych testowych: odtworzono dwa brakujące powiązania i jedną brakującą kartotekę; drugie uruchomienie nie wprowadziło dalszych zmian. Schemat zastosowano ponownie dwa razy bez utraty danych.

`npm run test:provider-booking-clients` uruchamia testy. `npm run verify:provider-booking-clients` wymaga działającego lokalnego API, panelu i PostgreSQL; obejmuje migrację i próbę integracyjną. Nie wdrażano zmian na serwer zewnętrzny.

Naprawa nie zamyka A33: stałego rabatu, rozbudowanych danych fakturowych klienta, jego nieobecności i wielu notatek z tytułami. Powiązanie opiera się na obecnym identyfikatorze logowania, czyli e-mailu platformy; ewentualna przyszła zmiana e-maila samego konta Clingo będzie wymagała przeniesienia tej tożsamości. Edycja e-maila kontaktowego w kartotece już teraz zachowuje historię.
