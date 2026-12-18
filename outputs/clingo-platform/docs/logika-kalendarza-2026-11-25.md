# Logika kalendarza i otwierania zleceń

25 listopada 2026. Naprawiono A03, A05 i A44 z audytu wykonawcy, z zachowaniem ograniczenia użytkownika: bez zmiany wyglądu i układu interfejsu. Nie zmieniano stylów, geometrii kafelków, osi godzin ani zestawu kontrolek.

## Zmiany zachowania

- „Najbliższe zlecenie” uwzględnia rzeczywisty czas zakończenia. Pomija minione terminy, odwołane i zakończone zlecenia oraz sesje zwolnione po zakończeniu projektu. Trwająca zaplanowana sesja pozostaje dostępna do chwili jej końca.
- Czas ręcznych wpisów jest interpretowany w strefie Europe/Warsaw. Rezerwacje korzystają z zapisanych znaczników początku i końca, także podczas zmiany czasu. Wybór aktualizuje się co 15 sekund oraz po powrocie do okna, bez oczekiwania na zmianę danych zamówienia.
- Link rezerwacji Clingo prowadzi do istniejącego widoku szczegółów na `/orders`. Przekazuje identyfikator rezerwacji i dokładny identyfikator sesji. Złożony identyfikator `booking:...` nie trafia do trasy przyjmującej UUID.
- Ręczne wpisy zachowują dotychczasową trasę szczegółów. Z tego samego mechanizmu linkowania korzystają istniejące odnośniki w analizach.
- Zmiana parametrów odnośnika otwiera właściwe zamówienie i inicjalizuje jego szczegóły ponownie. Zamknięcie szczegółów otwartych z parametrów usuwa te parametry, dzięki czemu ten sam odnośnik można wykorzystać ponownie.
- Odwołane i zwolnione sesje są odfiltrowane z aktywnego kalendarza dnia, tygodnia i miesiąca oraz ich liczników. Dane pozostają w API, liście zleceń i historii; nie przepisuje się statusów ani danych zamówienia.

## Weryfikacja

- Kontrola typów panelu wykonawcy — powodzenie.
- 28 testów jednostkowych i regresyjnych: linki, granice terminów, trwające sesje, zima/lato, powtórzona godzina przy zmianie czasu, przejście przez północ, pomijanie błędnych starszych danych, zapis i uprawnienia zleceń oraz istniejące obliczenia analiz.
- `scripts/verify-provider-calendar-logic.cjs` — PostgreSQL, rzeczywiste API i Chrome. Utworzono publiczny projekt wielosesyjny i ręczne zlecenia na osobnym koncie. Sprawdzono wybranie drugiej sesji po upływie pierwszej, poprawny odnośnik, ponowne otwarcie, zmianę sesji w działającym widoku, aktualizację po zmianie czasu, otwarcie ręcznego wpisu, brak odwołanych wpisów w trzech widokach kalendarza i ich obecność w historii. Obce konto nie mogło otworzyć szczegółów. Brak błędów JavaScript. Dane testowe zostały usunięte.

Lokalne polecenia: `npm run test:provider-calendar-logic` oraz `npm run verify:provider-calendar-logic`. Test przeglądarkowy wymaga działającego API na porcie 4000, panelu na 3001 i PostgreSQL na 55432.

## Granica tej naprawy

Kalendarz nie jest jeszcze w pełni zgodny z zakresem. A01 — zlecenia poza stałą osią godzin — oraz A02 — nakładanie równoczesnych wpisów w tygodniu — pozostają otwarte. Ich naprawa zmieniłaby oś lub rozmieszczenie kafelków. A04 — brakujące informacje i docelowe podglądy kafelków — również pozostaje otwarty.

Te fragmenty wymagają odrębnej zgody na zmianę widoku. Jeśli odpowiedniego wariantu nie ma w dostępnym projekcie, przed wdrożeniem należy poprosić o link do właściwego widoku Figmy zgodnie z AGENTS.md. Nie zastąpiono projektu samodzielnie wymyślonym układem. Nie wdrażano zmian na serwer zewnętrzny.
