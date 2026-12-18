# Analizy wszystkich osób przypisanych do zlecenia

25 listopada 2026. Naprawa technicznego błędu A42 z audytu wykonawcy. Zachowano istniejące ekrany, kolumny, style i układ panelu.

## Zachowanie

- Filtr pracownika obejmuje każdą osobę z zapisanej obsady. Dotyczy bieżącego okresu, porównania z poprzednim okresem, wykresów, szczegółów oraz CSV.
- Zestawienia korzystają z pełnej obsady zapisanej przy danej sesji. Nazwiska historycznych członków ekipy pozostają dostępne także po usunięciu osoby z bieżącej listy pracowników.
- Gdy dostępny jest pełny zapis `employees`, określa on obsadę. Starsze wpisy korzystają kolejno z `employeeIds`, pojedynczego `employeeId` albo dotychczasowej kategorii osoby usuniętej/bez przypisania. Powtórzone identyfikatory są liczone raz.
- Lista wyboru preferuje bieżącą nazwę aktywnego pracownika z kartoteki. Szczegóły historyczne i CSV zachowują nazwiska zapisane przy realizacji.
- Wyniki pracowników obejmują wszystkich uczestników wykonanych zleceń. Po wybraniu konkretnej osoby ranking dotyczy tej osoby; pozostali współwykonawcy nie wracają do niego jako dodatkowe wiersze.
- Wykorzystanie grafiku uwzględnia zlecenia wybranej osoby, także gdy nie jest pierwsza na liście. Zachowuje odliczanie nieobecności i łączenie nakładających się przedziałów. Odwołane oraz zwolnione sesje nie zajmują czasu.
- Każde zlecenie jest liczone raz w wyniku firmy, usług, klientów i na wykresie. Udział kilku osób nie mnoży łącznej kwoty ani liczby zleceń firmy.

## Znaczenie wartości i godzin

W tej naprawie zachowano istniejące znaczenie kolumny „Wartość zamówień”: wartość wykonanych zleceń, w których uczestniczyła osoba. Przy wspólnym zleceniu za 300 zł każda z dwóch osób ma w swoim zestawieniu 300 zł, a firma łącznie 300 zł. Wiersze pracowników są zestawieniami uczestnictwa i nakładają się; ich suma nie stanowi łącznego wyniku firmy. Godziny danego pracownika wynikają z czasu przypisanej mu sesji.

To bieżące założenie zachowujące znaczenie istniejącego panelu. Użytkownik otrzymał pytanie o ewentualny równy podział wartości; na moment tej naprawy decyzja pozostaje otwarta. Obliczenia nie opisują wynagrodzeń ani podziału płatności. Szczegółowe docelowe KPI pozostają do ustalenia, zgodnie z otwartą specyfikacją analiz na stronie 37 zakresu.

## Weryfikacja

- Kontrola typów panelu — powodzenie.
- 16 testów jednostkowych i regresyjnych: druga i kolejne osoby, oba porównywane okresy, rankingi, sumy firmy liczone raz, nieobecności, historia, zduplikowane metadane, stare pojedyncze przypisania, CSV oraz istniejące wskaźniki.
- `scripts/verify-provider-analytics-team.cjs` — rzeczywiste API, PostgreSQL i Chrome. Utworzono rezerwacje z dwuosobową obsadą, stany wykonane/zaplanowane/odwołane oraz ręczne zlecenie bez przypisania. Daty przesunięto wyłącznie na własnych danych testowych, aby sprawdzić okres historyczny.
- Test potwierdził wynik firmy 650 zł z trzech wykonanych zleceń oraz wynik drugiej osoby 300 zł i 25% wykorzystania grafiku. Sprawdzono poprzedni okres, dane usuniętej drugiej osoby, bieżącą nazwę zmienionego pracownika, pełną ekipę w szczegółach i CSV, poprawny odnośnik do rezerwacji, widok mobilny i brak dostępu z obcej działalności. Brak błędów JavaScript. Dane testowe usunięto.
- Dotychczasowy `scripts/verify-provider-analytics.cjs` przeszedł test sześciu KPI, filtrów, wykresów, porównania okresów, szczegółów, CSV, mapy obciążenia, rankingu, błędów i ponowienia, pustego stanu, obrazów i widoku mobilnego.
- Wyniki rzeczywistego przebiegu: `tmp/provider-analytics-team-integration.json`.

Uruchamianie: `npm run test:provider-analytics`, `npm run verify:provider-analytics-team`. Test integracyjny wymaga działającego lokalnego API na porcie 4000, panelu na 3001 i PostgreSQL na 55432. Nie zmieniano schematu bazy ani danych użytkownika. Nie wdrażano zmian na zewnętrzny serwer.
