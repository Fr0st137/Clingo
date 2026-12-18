# Zapis i odczyt ręcznych zamówień jednosesyjnych

Naprawa z 24 listopada 2026 dotyczy A09 oraz części cenowej A08 z audytu wykonawcy. Nie zmieniono układu, stylów, przycisków ani ekranów. Istniejące widoki otrzymują poprawne dane.

## Zachowanie

- Formularz zapisuje powierzchnię, wybrane dodatki z ilością i ceną, własne pozycje, rabat oraz dane fakturowe w `provider_jobs.order_details`. Notatka jest osobnym polem.
- Domyślna cena podstawowa wynika z metrażu i stawki za m² wybranej usługi. Przykład: 80 m² × 3 zł oraz mycie okien za 30 zł daje 270 zł. Poprzedni formularz używał niezależnej ceny bazowej 150 zł i dawał 180 zł.
- API ponownie liczy wycenę i odrzuca niezgodną sumę, nieaktualną wersję usługi, obce dodatki i błędne ilości. Powierzchnia jest całkowita, mieści się w przedziałach oferty i istniejącym systemowym limicie 10 000 m².
- Szczegóły, zakładka dodatków, podsumowanie i dane do faktury korzystają z zapisanego stanu zamówienia. Odczyt działa bezpośrednio po zapisie, z listy i po odświeżeniu strony.
- Zmiana notatki, pracownika, terminu albo statusu nie usuwa szczegółów. Późniejsze zmiany cennika nie zmieniają historycznej wyceny. Ręczna zmiana końcowej ceny zachowuje składniki i pokazuje uzgodnioną korektę w istniejącym podsumowaniu.
- Konflikt zmienionego cennika odświeża usługę i wraca do sprawdzenia formularza. Wybrane dane pozostają w formularzu, a zapis wymaga ponownego przejścia podsumowania.
- Starsze zamówienia odzyskują dane z rozpoznawalnego początku notatki generowanej przez poprzedni formularz. Oryginalna notatka pozostaje nienaruszona. Przy kolejnej edycji odzyskane dane są zapisywane osobno, przed ewentualnym zastąpieniem notatki. Zapisane wcześniej ceny są zachowane. Brakujących lub niejednoznacznych informacji nie rekonstruuje się z dzisiejszego cennika.

Pozostała część A08 dotycząca domyślnego czasu, pełna późniejsza edycja metrażu i dodatków oraz proces wystawiania faktur nie są zamknięte tą naprawą. Naprawa nie obejmuje rezerwacji publicznych ani projektów wielosesyjnych; ich istniejące reguły pozostają objęte testami regresji.

## Weryfikacja

- Kompilacja API i kontrola typów panelu.
- 65 testów: zapis/odczyt, błędne dane, uprawnienia, konflikty wersji, wycena, zachowanie parametrów, kompatybilność starszych notatek, projekty i dostępność pracowników.
- `scripts/verify-manual-order-details.cjs`: rzeczywisty zapis przez formularz z przypisanym pracownikiem, 80 m², dwoma myciami okien, trzema własnymi pozycjami jednostkowymi, rabatem 10% i danymi fakturowymi. Oczekiwana cena 303,75 zł jest zgodna w podsumowaniu, API i PostgreSQL.
- Ten sam przebieg sprawdza konflikt zmiany usługi, ponowne otwarcie i odświeżenie na komputerze oraz telefonie, późniejszą zmianę cennika, notatki, daty i uzgodnionej ceny, odzyskanie starej notatki oraz odrzucenie odczytu i zapisu przez obce konto.
- Migrację wykonano ponownie dwa razy na zapisanym zamówieniu testowym; dane pozostały takie same. Konta i zamówienia testowe zostały usunięte po sprawdzeniu.

## Uruchamianie i wdrożenie

`npm run test:manual-orders` uruchamia podstawowe testy tej naprawy. `npm run verify:manual-orders` sprawdza lokalne API, PostgreSQL i panel (odpowiednio porty 4000, 55432 i 3001), dodając wcześniej pole bazy, jeśli go brakuje.

Migracja `apps/api/src/database/migrations/20261124-manual-order-details.sql` została zastosowana lokalnie. Dodaje jedną opcjonalną kolumnę JSON bez przepisywania wcześniejszych zamówień. Na innych środowiskach należy zastosować ją przed uruchomieniem nowej wersji API przy wyłączonej synchronizacji schematu. Nie wdrażano tej zmiany na zewnętrzny serwer.
