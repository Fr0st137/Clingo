# Bezpłatne usługi dodatkowe

25 listopada 2026. Naprawiono A19 z audytu panelu wykonawcy. Zakres na stronie 10 dopuszcza niewykonywanie dodatku, wykonanie bezpłatne oraz wykonanie za wskazaną kwotę.

## Zachowanie

- W istniejącym polu ceny dodatku można wpisać `0` albo `0,00`. Dotyczy zmiany ceny już wybranego dodatku oraz dodania go z istniejącego okna. Usunięcie dodatku nadal oznacza brak tej czynności w ofercie.
- Szkic zapisuje cenę zero i odtwarza ją po ponownym otwarciu. Taką ofertę można opublikować.
- Ogłoszenie, dane tablicy, wycena, kalendarz i podsumowanie klienta zachowują dodatek wraz z ilością i kwotą 0 zł. Cena zero nie usuwa wybranej czynności z zamówienia.
- Dodatek rozliczany za 30 minut nadal wydłuża rezerwację, również gdy jest bezpłatny. Kalkulacja projektu zachowuje odpowiadający mu nakład pracy.
- Ręczne zamówienie zapisuje ilości oraz zerowe ceny dodatków w szczegółach i podsumowaniu. Ponowne otwarcie zachowuje ten zapis także po późniejszej zmianie cennika oferty.
- Cena podstawowa usługi i stawka za metr nadal muszą być dodatnie. Kwoty ujemne, niepełne oraz z nadmierną precyzją pozostają odrzucane. Walidacja API nadal wymaga całkowitej liczby groszy.

Zmiana obejmuje wyłącznie walidację i użycie istniejących pól. Nie zmieniano stylów, układu, tekstów ani zestawu kontrolek. Nie wprowadzano osobnego przełącznika „za darmo”. Nie zmieniano schematu bazy ani wcześniejszych ogłoszeń i zamówień użytkownika.

## Weryfikacja

- Budowanie API i kontrola typów panelu wykonawcy zakończyły się powodzeniem.
- 32 testy jednostkowe i regresyjne: ceny oferty, ograniczenia podstawowych stawek, wycena tablicy i profilu, zapis szczegółów zamówienia ręcznego, rabaty, ilości i nakład pracy projektu. Cztery nowe przypadki obejmują bezpłatne dodatki w tych przepływach.
- `scripts/verify-free-addons.cjs` przeszedł na rzeczywistym API, PostgreSQL i Chrome. Sprawdzono istniejące pole ceny, okno dodawania dodatku, szkic, odczyt, publikację, dane tablicy, profil, odświeżenie, kalendarz, podsumowanie i potwierdzenie zamówienia klienta.
- W teście wybrano trzy bezpłatne mycia okien i dwie jednostki bezpłatnego prasowania. Cena 300 zł pozostała bez zmian, a czas rezerwacji wzrósł o 60 minut. Rezerwacja w bazie i panelu wykonawcy zachowała obie czynności, ilości oraz wartości 0 zł.
- Ręczne zamówienie z przypisanym pracownikiem zapisano z tymi samymi dodatkami i ponownie otwarto w istniejących szczegółach. Po zmianie obu cen dodatków na 10 zł nowa wycena wyniosła 350 zł, a wcześniejsza rezerwacja i ręczne zamówienie zachowały 300 zł oraz zerowe ceny dodatków.
- Sprawdzono szczegóły na komputerze i telefonie oraz odrzucanie ujemnej ceny dodatku i zerowej ceny podstawowej. Brak błędów JavaScript. Wszystkie własne dane testowe usunięto.
- Wyniki przebiegu: `tmp/free-addons-integration.json`.

Uruchamianie: `npm run test:free-addons` oraz `npm run verify:free-addons`. Test integracyjny wymaga lokalnego API na porcie 4000, panelu na 3001, strony klienta na 3000, PostgreSQL na 55432 oraz Chrome. Nie wdrażano zmian na zewnętrzny serwer.

## Pozostały zakres

A18, czyli katalog dodatków zależny od rodzaju usługi i zasady własnych dodatków, pozostaje otwarte. Nie zmieniano usług cyklicznych z A20. Ta naprawa nie obejmuje automatycznego wyznaczania czasu ręcznego zamówienia z A08: ręcznie wybrany przedział nadal określa jego termin, a zerowa cena nie powoduje utraty zapisanych czynności.
