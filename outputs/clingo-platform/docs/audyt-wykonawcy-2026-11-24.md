# Audyt panelu wykonawcy Clingo

Stan z 24 listopada 2026. Badana wersja znajduje się w `outputs/clingo-platform`. Panel działał lokalnie na porcie 3001, API na 4000, a strona klienta na 3000.

**Późniejsza naprawa z 24 listopada:** A09 oraz część cenowa A08 zostały naprawione lokalnie po tym audycie. Metraż, dodatki, rabat i dane fakturowe są zapisywane osobno, odczytywane przez istniejące szczegóły i zachowywane przy kolejnych edycjach. Starsze notatki są obsługiwane zgodnie z opisem w [raporcie naprawy](naprawa-zapisu-zamowien-2026-11-24.md). Poniższe tabele zachowują stan wykryty w audycie; pozostała część A08 i inne punkty pozostają otwarte.

**Naprawa z 25 listopada:** A03, A05 i A44 zostały naprawione lokalnie bez zmiany wyglądu i układu. [Raport logiki kalendarza](logika-kalendarza-2026-11-25.md) opisuje filtrowanie odwołanych wpisów, wybór najbliższego terminu oraz otwieranie właściwej sesji. A01, A02 i A04 pozostają otwarte, ponieważ wymagają ingerencji w widok.

**Kolejna naprawa z 25 listopada:** A32 zostało naprawione lokalnie. Klienci rezerwacji trafiają do kartoteki, otrzymują trwałe powiązanie historii i są dopasowywani do jednoznacznych wcześniejszych kontaktów. [Raport kartoteki rezerwacji](kartoteka-rezerwacji-2026-11-25.md) opisuje ochronę przed duplikatami, edycję danych kontaktowych i uzupełnienie starszych powiązań. A33 pozostaje otwarte.

**Analizy z 25 listopada:** naprawiono techniczny błąd A42 — pomijanie drugiej i kolejnych osób w filtrach, rankingach i wykorzystaniu grafiku. [Raport analiz zespołu](analizy-zespolu-2026-11-25.md) opisuje obliczenia, zgodność starszych danych i testy. Docelowe zasady podziału wartości między osoby oraz szczegółowe KPI pozostają do ustalenia; bieżący panel pokazuje wartość zleceń, w których dana osoba uczestniczyła, przy jednokrotnym liczeniu wyniku firmy.

**Dodatki z 25 listopada:** A19 zostało naprawione lokalnie bez zmiany wyglądu. Istniejące pola akceptują cenę 0 zł przy zapisie szkicu i publikacji. [Raport bezpłatnych dodatków](bezplatne-dodatki-2026-11-25.md) opisuje wycenę, zachowanie ilości i czasu pracy, zapis rezerwacji i zamówień ręcznych oraz ochronę wcześniejszych cen. A18, A20 oraz pozostała część A08 pozostają otwarte.

Audyt obejmuje 44 otwarte ustalenia o różnej wadze. Część stanowią błędy istniejących funkcji, część braki względem zakresu, a część znane prace odłożone lub wymagające ustalenia szczegółów. Numeracja A01–A44 dotyczy tego audytu. Starsze R01–R38 zestawiono dalej, żeby oddzielić usunięte problemy od nadal aktualnych.

Zmiany UI wymagają wcześniejszej, wyraźnej zgody użytkownika, zgodnie z ustaleniem z 24 listopada 2026. W tym audycie wykonano odczyt kodu, testy i utworzono dokumentację wyników. Utworzone konta, działalności, rezerwacje i pliki testowe w bazie usunięto po badaniu.

**Podstawa porównania**

- [Zakres Clingo.pdf](../../../Zakres%20Clingo.pdf), 39 stron. Przeczytano mechaniki systemowe na stronach 2–10 oraz całą perspektywę wykonawcy na stronach 23–39. Wymagania zdjęć i sposobu wejścia uzupełniają opis zamawiania po stronie klienta.
- [Zamówienia Clingo.pdf](../../../Zam%C3%B3wienia%20Clingo.pdf), 9 stron. Przeczytano model zwykłego zamówienia i projektu, w tym rozliczenie, przydziały, historię i edycję sesji.
- Aktualne komponenty podłączone do tras panelu i obsługujące je usługi API. Istnienie starszego, nieosiągalnego komponentu traktowano jako kontekst techniczny.
- Poprzedni [raport R01–R38](raport-zgodnosci-z-zakresem-wykonawca-2026-10-25.md) oraz dokumentacja późniejszych zmian były listą kontrolną do ponownego sprawdzenia.

Numery stron poniżej oznaczają fizyczne strony PDF, liczone od 1. Z oznacza dokument zakresu, O dokument zamówień.

**Metoda i granice sprawdzenia**

- **B** oznacza odtworzenie w Chrome przez prawdziwy interfejs lokalnej aplikacji.
- **A** oznacza rzeczywistą odpowiedź API lub odczyt danych PostgreSQL na odrębnych danych testowych.
- **K** oznacza potwierdzenie w aktywnym kodzie ekranu i jego zaplecza.
- **T** oznacza sprawdzenie reguły istniejącymi testami lub bezpośrednim wywołaniem rzeczywiście używanej funkcji obliczeniowej.
- **P1** oznacza priorytet w podstawowym przepływie zlecenia, danych lub komunikacji. **P2** obejmuje istotne uzupełnienia funkcjonalne. **P3** obejmuje komunikaty i dopracowanie.

Otworzono 22 widoki. Wszystkie zwróciły HTTP 200 i nie zarejestrowano błędów wykonania JavaScript w tych przejściach. Osobno odtworzono HTTP 404 dla bezpośredniego odnośnika do rezerwacji Clingo. Badanie obejmuje środowisko lokalne i zachowanie funkcjonalne. Nowe porównanie wszystkich ekranów z Figmą, działanie usług produkcyjnych i próby obciążenia pozostają poza zebranymi dowodami.

**Wyniki sprawdzeń**

- Kompilacja API oraz kontrola typów panelu zakończyły się powodzeniem.
- Przeszły 103 istniejące testy dotyczące pracowników, ustawień, klientów, usług, zleceń, projektów, obsady, opinii, notatek, historii i analiz.
- `verify-manual-project.cjs` zakończył się powodzeniem. Obejmuje rzeczywisty wybór dodatków, planowanie, obsadę, zapis, ponowienia, konflikty i uprawnienia. Wymuszony konflikt konfiguracji z odpowiedzią 409 stanowi oczekiwany element tej próby.
- `verify-project-completion.cjs` zakończył się powodzeniem. Obejmuje wcześniejsze zakończenie publicznych i ręcznych projektów, zwolnienie terminów, zachowanie historii, równoległe zapisy, ponowne otwarcie i widok mobilny.
- Dodatkowy przebieg audytu sprawdził publikację oferty, rezerwację klienta ze zdjęciem, kartotekę klientów, zapis ręcznego zlecenia przez UI, widoki kalendarza, eksport grafiku i działanie przycisków panelu abonamentu.

## Kalendarz i otwieranie zleceń

| ID | Priorytet i rodzaj | Potwierdzony stan i skutek | Oczekiwane zachowanie i podstawa | Dowód |
|---|---|---|---|---|
| A01 | P1, błąd | Widok dnia obejmuje 08–21, a tygodnia 08–20. Zlecenia 06–07 i 22–23 zostały przyjęte przez API i są zapisane, ale nie widać ich na tych osiach. W dniu z pięcioma wpisami pokazano trzy. | Zakres kalendarza powinien umożliwiać obejrzenie wszystkich zapisanych terminów. Z 28–29. | B, A, K. `DayAppointment`, `DayCalendar`, `WeekAppointment` w [provider-jobs-page.tsx](../apps/provider/components/provider-jobs-page.tsx). |
| A02 | P1, błąd | Dwa równoczesne zlecenia różnych pracowników zajmują w widoku tygodnia dokładnie ten sam prostokąt. Jedno zasłania drugie. Widok dnia ma osobne kolumny. | Równoczesne zlecenia muszą być dostępne do odczytu i otwarcia. Z 29 oraz model równoległej pracy. | B, A, K. W dowodzie oba prostokąty mają x=578,42, y=429, szerokość 126,42 i wysokość 116 px. |
| A03 | P2, rozbieżność | Anulowane zlecenia pozostają w kalendarzu jako ostrzegawcze kafelki. Domyślny filtr kalendarza obejmuje wszystkie statusy. | Anulowany projekt powinien zniknąć z aktywnego kalendarza i zwolnić terminy. Z 9, O 9. Dostępność jest zwalniana, problem dotyczy prezentacji. | B, A, K. W dniu testowym nadal widoczny był anulowany wpis 15–16. |
| A04 | P2, brak | W kafelku dnia brakuje ceny i liczby dodatków. Tygodniowe kafelki nie mają wymaganego podglądu adresu po najechaniu. Miesięczne mają krótki tytuł zamiast podglądu godzin, klienta, adresu i dodatków. | Zestaw informacji dla każdego widoku opisano na Z 29. | B, K. `MonthCalendar`, `WeekAppointment`, `DayAppointment`. |
| A05 | P1, błąd | Odnośnik „Najbliższe zlecenie” buduje `/orders/<job.id>/edit`. Publiczna rezerwacja ma identyfikator `booking:<UUID>:<sesja>`, natomiast trasa przyjmuje wyłącznie UUID. Odtworzono HTTP 404. | Otwarcie rezerwacji powinno prowadzić do jej rzeczywistych szczegółów. | B, K. [provider-shell.tsx](../apps/provider/components/provider-shell.tsx), [trasa edycji](../apps/provider/app/orders/[orderId]/edit/page.tsx). Prawidłowo działa wejście przez `/orders?booking=<UUID>`. |
| A44 | P2, błąd logiczny | „Najbliższe zlecenie” sprawdza datę od dzisiaj i sortuje od najwcześniejszej godziny. Nie odrzuca wcześniejszych, już zakończonych czasowo wpisów z dzisiejszego dnia, jeśli zachowały status zaplanowanego. | Najbliższy termin powinien uwzględniać bieżącą godzinę. | K. `ProviderNextOrder` w provider-shell.tsx. Zapisany status i upływ czasu są tu odrębnymi informacjami. |

## Tworzenie i obsługa zamówień

| ID | Priorytet i rodzaj | Potwierdzony stan i skutek | Oczekiwane zachowanie i podstawa | Dowód |
|---|---|---|---|---|
| A06 | P1, brak | Zwykła rezerwacja klienta pozwala zmienić status, przełożyć termin z zachowaniem długości i zmienić obsadę. Brakuje edycji powierzchni z pytaniem o przeliczenie ceny, częstotliwości, niezależnego końca i dodawania pozycji cenowych. | O 3–4, Z 5–6 i 30–31. | B, K. [provider-order-details.tsx](../apps/provider/components/provider-order-details.tsx), [provider-bookings.controller.ts](../apps/api/src/provider/provider-bookings.controller.ts). |
| A07 | P1, brak | Brakuje procesu rozliczenia zapisanego zlecenia, rabatu po utworzeniu, numeracji oraz wystawienia faktury VAT i Pro forma. Pola fakturowe przy tworzeniu ręcznego zlecenia zapisują opis w notatce. | Rozliczenie i dokumenty przed, w trakcie i po realizacji. Z 6, 9, 29–32, O 3 i 8. | B, K. Aktywne szczegóły zleceń, model zlecenia i kontrolery nie realizują wystawiania dokumentów. |
| A08 | P1, błąd spójności | Ręczne zlecenie jednosesyjne bierze podstawową cenę i czas z `offer.priceMinor` oraz `durationMinutes`. Zmiana metrażu nie przelicza ich według konfiguracji za m². W próbie 80 m² przy stawce 3 zł/m² i oknach za 30 zł zapisano 180 zł. Cena według konfiguracji ogłoszenia wynosiłaby 270 zł. | Domyślna wycena powinna odpowiadać wybranej powierzchni i ustawieniom usługi, a uzgodniona ręczna cena powinna być czytelnie określona. Z 24–27, 30–32. | B, A, K. `selectOffer` i `quote` w [provider-single-order-editor.tsx](../apps/provider/components/provider-single-order-editor.tsx). To różnica między dwoma zapisanymi modelami ceny. |
| A09 | P1, błąd danych w szczegółach | Ręczne zlecenie zapisuje metraż, dodatki, rabat i dane fakturowe jako tekst w `notes`. Po ponownym otwarciu pole powierzchni pokazuje „—”, a zakładka dodatków „Brak usług dodatkowych”, mimo że koszt dodatku jest w cenie. | Zachować uporządkowane parametry i prezentować je przy późniejszym odczycie oraz edycji. Z 29–32, O 3–4. | B, A, K. W próbie notatka zawierała 80 m² i jedno mycie okien, natomiast `summary` i `addOns` w odpowiedzi były nieobecne. |
| A10 | P1, rozbieżność obsady | Ręczne zlecenie można utworzyć bez osoby i później usunąć ostatnią osobę. Formularz jednosesyjny umożliwia przypisanie jednej osoby, nawet gdy sugerowana obsada jest większa. Brakuje potwierdzenia realizacji z mniejszą ekipą. | Minimum jednej osoby i potwierdzenie mniejszej obsady opisano w O 3 i Z 30. Ewentualny wyjątek dla zleceń zewnętrznych wymaga ustalenia. | B, A, K. W próbie zapisano zlecenie z `employeeId=null`. Publiczne rezerwacje i projekty mają silniejsze reguły obsady. |
| A11 | P2, brak | Formularz zewnętrznego zlecenia nie ma wyboru, czy rezerwować dostępność. Zlecenie bez osoby blokuje wszystkich pracowników w danym czasie. | Wyboru blokowania terminu wymaga Z 28. | A, K. Dla zlecenia bez obsady endpoint dostępności zwrócił zero wolnych osób przy trzech pracownikach z pełną zmianą. |
| A12 | P2, częściowo | Zwykłe zlecenie ma podgląd wersji i statusu zamiast pełnej historii. Prywatne notatki do rezerwacji klienta są niedostępne. Notatki z tytułami i historia działają dla ręcznych projektów, a historia także dla publicznych projektów. | O 3, Z 6 i 30–33 wymagają własnych notatek i historii zmian. | B, K. Przycisk historii zwykłego zlecenia pokazuje „Pełna historia zmian nie jest jeszcze dostępna”. |
| A13 | P1, regresja dostępnego ekranu | API zwraca zdjęcia klienta i sposób udostępnienia lokalu, ale aktywny drawer zwykłego zamówienia ich nie pokazuje. Starszy komponent `ProviderBookingDetails` zawiera oba elementy, lecz normalne otwarcie rezerwacji korzysta z `ProviderOrderDetails`. W publicznym projekcie informacje są dostępne przez edytor projektu. | Dostęp do informacji o lokalu i zdjęciach dla osoby realizującej zamówienie. Z 15–16 i model zamawiania. | B, A, K. W API jedna fotografia, w normalnych szczegółach brak jej prezentacji. [provider-job-editor.tsx](../apps/provider/components/provider-job-editor.tsx). |
| A14 | P1, brak | Przyjętego ręcznego projektu nie można anulować jako całości. Drawer sesji ukrywa „Odwołaj”, edytor projektu oferuje zakończenie, a endpoint `multi-orders/:id/action` odrzuca tylko oczekujące zgłoszenia. Utworzone przez aktualny planer projekty mają status accepted. | Anulowanie całego projektu z ostrzeżeniem i zwolnieniem terminów. Z 9 i 32, O 8–9. | B, A, K. W zapisanym projekcie dostępne są edycja, sesje, zakończenie, notatki i historia, bez anulowania. Zakończenie nie reprezentuje odwołania. |
| A15 | P2, częściowo | Nowy ręczny projekt ma tygodniowy planer z innymi zleceniami. Po zapisaniu otwiera się formularz sesji. Brakuje docelowego tygodniowego kalendarza zapisanego projektu z niebieskimi sesjami, szarymi innymi zleceniami i pełnym panelem danych. | Z 31–33. | B, K. [provider-manual-project-page.tsx](../apps/provider/components/provider-manual-project-page.tsx), [provider-project-editor.tsx](../apps/provider/components/provider-project-editor.tsx). Sama edycja harmonogramu jest wdrożona. |
| A16 | P1, brak | Zapisany projekt zachowuje uzgodnioną łączną cenę przy zmianie metrażu i harmonogramu. Nie ma późniejszej edycji rabatu, dodatków, własnych pozycji ani danych do faktury. Parametry dostępne przy tworzeniu projektu nie mają kompletnego odpowiednika po zapisie. | Z 9 i 31–32, O 8. Przy zmianie metrażu potrzebne są odrębne reguły aktualizacji ceny zależne od typu zlecenia. | B, K. Kontroler projektu i formularz edycji przyjmują harmonogram, metraż i potwierdzenia bilansu. |

## Usługi, ogłoszenia i zasięg

| ID | Priorytet i rodzaj | Potwierdzony stan i skutek | Oczekiwane zachowanie i podstawa | Dowód |
|---|---|---|---|---|
| A17 | P2, brak | Model oferty i pracownika ma cztery szerokie kategorie. Nie ma odrębnych identyfikatorów sprzątania po remoncie, elewacji, dachów, malowania dachówek itd. Nazwa wpisana w tytule nie tworzy reguł podtypu. | Pełna lista rodzajów usług w Z 34–35. | B, K. [provider-offers.ts](../apps/provider/lib/provider-offers.ts), [provider-offers.input.ts](../apps/api/src/provider/provider-offers.input.ts), [provider-client.ts](../apps/provider/lib/provider-client.ts). |
| A18 | P2, rozbieżność | Wspólny katalog dodatków pochodzi ze sprzątania, także dla mycia i malowania. Można dodać własny dodatek do ogłoszenia, a API przyjmuje go np. w kategorii painting. | Ustalony katalog dodatków dla rodzaju usługi. Własne pozycje dotyczą konkretnych zamówień. Z 10, 25–27. | B, A, K. Utworzenie ogłoszenia z własnym dodatkiem zwróciło 201. Osobny kompletny dokument dodatków jest przywołany w zakresie i wymaga dostarczenia, jeśli ma rozszerzać obecne materiały. |
| A19 | P2, błąd walidacji | Cena dodatku równa zero jest odrzucana. Można zrezygnować z dodatku albo wpisać dodatnią kwotę, ale wariant bezpłatny nie działa. | „Nie wykonuje”, „za darmo”, podana kwota. Z 10. | A, K. HTTP 400 z komunikatem o nieprawidłowej cenie. |
| A20 | P2, brak | Ogłoszenie ma jeden rabat cykliczny. Publikowane warianty to once i weekly. Brakuje wariantu miesięcznego i co dwa tygodnie oraz osobnych rabatów. Nie ma osobnego wyboru regularnego powtarzania dodatków. | Z 10, 15, 25–26, O 3. | A, K. Opublikowana oferta zwróciła tylko once i weekly. Automatyczne generowanie kolejnych wizyt wymaga osobnego doprecyzowania. |
| A21 | P2, częściowo | Odkurzacz ma przełącznik informacyjny. Brakuje odrębnej ceny, opcji płatnego przywiezienia oraz pełnego wyboru i naliczenia przez klienta. | Z 15–16 i 25–26. | K. `vacuumIncluded` w konfiguracji i tekst standardu w publikacji. |
| A22 | P2, brak | Brakuje odrębnej konfiguracji lat doświadczenia, opcjonalnego opisu doświadczenia i języków firmy na profilu. Publikacja używa dotychczasowych danych lub „Nie podano”. | Z 14 i 25–27. | B, K. Formularz, model oferty i `publishOffer`. |
| A23 | P2, niedostępna operacja UI | Lista usług kieruje do konfiguracji. Osiągalne akcje to podgląd, zapis szkicu i publikacja. Edytor pozwalający ustawić archived istnieje w kodzie, ale aktualna lista otwiera go wyłącznie dla nowej usługi. API ma obsługę archiwum. | Usunięcie lub kontrolowane archiwizowanie wybranego ogłoszenia z panelu. Z 34. | B, K. `setEditor` oraz odnośniki kart w [provider-services-page.tsx](../apps/provider/components/provider-services-page.tsx). |
| A24 | P2, częściowo | „Bez limitu” publikuje wspólny pułap 10 000 m². Brakuje limitów konfigurowanych dla rodzajów usług. Konfiguracja ogranicza liczbę przedziałów do 12 niezależnie od deklarowanej obsady. | Systemowy limit dla usługi oraz filtrowanie widełkami wykonawcy. Z 2–3, O 1. Konkretne wartości i uzasadnienie limitu liczby przedziałów wymagają ustalenia. | K. [provider-offer-publication.ts](../apps/api/src/provider/provider-offer-publication.ts), provider-offers.input.ts. |
| A25 | P2, rozbieżność | „Dodaj przedział” przy ostatnim przedziale bez limitu zmienia jego maksimum na minimum+99 i dopisuje kolejny przedział. | Zakres wymaga blokady dodawania kolejnych widełek po ustawieniu końcowego „Bez limitu”. Z 3. | K. `addTier` w [provider-service-config-page.tsx](../apps/provider/components/provider-service-config-page.tsx). |
| A26 | P2, prace odłożone | Akceptacja standardu jest wymagana, ale odnośnik prowadzi do strony opinii. W konfiguracji mycia i malowania nadal występuje wspólny tekst o standardzie sprzątania mieszkań. | Właściwa treść standardu dla usługi i dostępna ścieżka przeczytania. Z 1, 12, 14, 25–27. | K. Materiały standardów i projekt ekranów pozostają do dostarczenia według wcześniejszych ustaleń z użytkownikiem. |
| A27 | P1, prace odłożone | Zapisują się stawka za kilometr i promień. Publiczny zasięg porównuje miejscowość, bez rzeczywistego dystansu i naliczenia dojazdu. Promień powyżej 100 km jest odrzucany, choć opis planów zawiera 200 i 300 km. | Zasięg i cena dojazdu zgodne z ustawieniami oraz planem. Z 14, 23–27 i 38. | A, K. Dla 200 km API zwróciło 400. Integracja map i koszt dojazdu były wcześniej odłożone na prośbę użytkownika. |

## Pracownicy, grafiki i kartoteka klientów

| ID | Priorytet i rodzaj | Potwierdzony stan i skutek | Oczekiwane zachowanie i podstawa | Dowód |
|---|---|---|---|---|
| A28 | P2, brak | Dodawanie zdjęcia pracownika, utworzenie jego konta, wysłanie zaproszenia i wybór poziomu uprawnień są wyłączone. W bazie istnieją role membership, lecz nie ma kompletnego procesu zapraszania. | Z 34–35. Dokładny katalog dodatkowych ról wymaga ustalenia. | B, K. [provider-employee-form-page.tsx](../apps/provider/components/provider-employee-form-page.tsx). |
| A29 | P2, częściowo | Grafik pracownika jest wzorcem tygodniowym. Edycja godziny z widoku konkretnej daty kieruje do edycji całego wzorca. Kopiowanie na inne dni jest wyłączone. Nieobecności działają jako osobny mechanizm. | Wyjątki konkretnych dat oraz kopiowanie godzin. Z 35–36. | B, K. [provider-work-schedules-page.tsx](../apps/provider/components/provider-work-schedules-page.tsx), [provider-schedule.ts](../apps/provider/lib/provider-schedule.ts). |
| A30 | P2, rozbieżność | „Pobierz” generuje `grafik-2026-11-24.csv`. | Eksport grafiku do PDF wymagany na Z 36. | B, K. Pobrano plik i sprawdzono nazwę oraz kod eksportu. |
| A31 | P2, brak | Firma ma nazwę i adres, ale brakuje zapisu zdjęcia profilowego firmy oraz niezależnych dni i godzin działalności. Publiczna dostępność wynika z grafików osób. | Konfiguracja firmy po rejestracji i w ustawieniach. Z 24, 38–39. | B, K. Model ProviderAccountEntity, ustawienia i algorytm dostępności. Godziny pracowników rzeczywiście wpływają na rezerwacje. |
| A32 | P1, brak przepływu danych | Nowa rezerwacja klienta Clingo pojawia się w zleceniach, ale klient nie trafia do kartoteki. Lista klientów odczytuje tylko provider_clients. Zamówienia publiczne są dopasowywane dopiero do ręcznie istniejącej kartoteki po e-mailu. | Pełna lista klientów z rozróżnieniem klienta zewnętrznego i z platformy oraz jego zamówieniami. Z 33–34. | B, A, K. Po rezerwacji klienta platformy API listy klientów nadal zwracało tylko ręczny kontakt. |
| A33 | P2, brak | Kartoteka nie ma stałego rabatu, danych do faktury, osobnego numeru mieszkania, nieobecności klienta i wielu notatek z tytułami. Jest jedno pole notes. | Z 33–34. Nieobecność klienta i urlop pracownika są odrębnymi danymi. | B, K. [provider-clients-page.tsx](../apps/provider/components/provider-clients-page.tsx), provider-clients.entity.ts i provider-clients.service.ts. |

## Komunikacja i konto działalności

| ID | Priorytet i rodzaj | Potwierdzony stan i skutek | Oczekiwane zachowanie i podstawa | Dowód |
|---|---|---|---|---|
| A34 | P1, brak | Chat zawiera stałe przykładowe kontakty i wiadomości. Pole wiadomości oraz „Wyślij” są elementami graficznymi. Brakuje zapisu, wysyłania, wyszukiwarki i podglądu ostatnich rozmów z nagłówka. Kontakt ze szczegółów daje telefon/e-mail, a nie rozmowę ze stroną zlecenia. | Z 6, 29–30, 33 i 38, O 3. | B, K. [provider-chat-page.tsx](../apps/provider/components/provider-chat-page.tsx), provider-shell.tsx. |
| A35 | P1, brak | Dzwonek wykonawcy jest statyczną ikoną. Brakuje centrum powiadomień, filtrów i archiwum. Preferencje zapisują się, lecz wiadomości transakcyjne e-mail/SMS nie są wysyłane. Model ustawień nie ma opisanego przypomnienia o kończącym się czasie akceptacji projektu. | Z 8–9, 30, 37–38 i O 6, 8–9. | B, K. Nagłówek, ustawienia oraz kontrolery zamówień. Docelowa wysyłka e-maili była odłożona. Lokalny kod aktywacyjny jest osobną funkcją. |
| A36 | P2, brak | Pomoc otwiera ogólną instrukcję z odnośnikiem do ustawień. Brakuje opisanej strony wsparcia oraz danych kontaktowych e-mail i telefonu. | Z 37. | B, K. `ProviderSidebar` w provider-shell.tsx. Dane kontaktowe i treści pomocy wymagają materiałów od użytkownika. |
| A37 | P1, częściowo | Rejestracja zbiera e-mail i hasło, potem nazwę działalności. Brakuje etapów z NIP-em, danymi administracyjnymi, osobą kontaktową, potwierdzeniem hasła, wyborem planu i kontynuowaniem procesu po jego przerwaniu. Mechanizm kodu aktywacyjnego istnieje. | Z 23–24. | B, K. [provider-login-page.tsx](../apps/provider/components/provider-login-page.tsx). Lokalna aktywacja została celowo tymczasowo pominięta na wcześniejszą prośbę użytkownika, a wysyłka docelowa pozostaje odłożona. |
| A38 | P1, brak | Plan, karta, dane rozliczeniowe i faktury są przykładowe. „Zmień plan”, „Anuluj członkostwo” i pobranie faktur nie wykonują procesu. Zmiana karty otwiera formularz z wyłączonym zapisem. Brakuje odnawiania, wznowienia, powtarzalnego BLIK-a, reakcji na nieudaną płatność, realnych limitów i podbić. | Z 10–11, 23–24 i 38. | B, K. [provider-payment-methods-page.tsx](../apps/provider/components/provider-payment-methods-page.tsx), [provider-change-card-dialog.tsx](../apps/provider/components/provider-change-card-dialog.tsx). Kliknięcie „Zmień plan” nie zmieniło widoku. |
| A39 | P2, brak | Po utworzeniu działalności użytkownik trafia do panelu bez samouczka dodania pierwszego ogłoszenia i wskazania podstawowej konfiguracji. | Z 39. | K. Rejestracja i obsługa sesji wykonawcy. |
| A40 | P2, częściowo | Nie można zmienić i potwierdzić e-maila logowania, potwierdzić telefonu ani usunąć konta. Eksport obejmuje profil, preferencje i pracowników, bez klientów, usług, zamówień, opinii i nieobecności. | Z 38. Dokładną zawartość kopii danych i zasady usuwania przy aktywnych zleceniach należy ustalić. | B, A, K. [provider-settings.service.ts](../apps/api/src/provider/provider-settings.service.ts), provider-settings-data-page.tsx. |
| A41 | P2, niespójność | `/settings/calendar` pokazuje podgląd z wyłączonym wyborem widoku i kolorów. Jednocześnie menu opcji bezpośrednio w kalendarzu potrafi zapisać domyślny widok i kolory homes/offices lokalnie w przeglądarce. Ustawienia firmy opisane na Z 38 nie mają tu formularza dni i godzin. | Dostępna i spójna obsługa ustawień. Personalizacja kolorów jest elementem istniejącego UI, a niezależne godziny firmy są wymaganiem zakresu. | B, K. provider-settings-calendar-page.tsx i provider-calendar-options.tsx. Synchronizacja kolorów między urządzeniami wymaga decyzji produktowej. |

## Analizy i komunikaty

| ID | Priorytet i rodzaj | Potwierdzony stan i skutek | Oczekiwane zachowanie i podstawa | Dowód |
|---|---|---|---|---|
| A42 | P2, błąd | Filtr i ranking analiz identyfikują pracownika przez employeeId pierwszej osoby. Dla zlecenia z employeeIds=[a,b] filtr osoby b zwraca zero zleceń. To samo ogranicza dane przekazywane do analizy obciążenia po wybraniu tej osoby. | Filtrowanie po każdym rzeczywiście przypisanym członku zespołu. Wzory szczegółowych KPI wymagają osobnej specyfikacji, zgodnie z Z 37. | T, K. Wywołanie aktywnej funkcji analyzeJobs wykazało 0 wyników dla drugiej z dwóch osób. [provider-analytics.ts](../apps/provider/lib/provider-analytics.ts), provider-analytics-dashboard.ts. |
| A43 | P3, błędne komunikaty | Edycja pracownika nadal mówi, że grafik nie wpływa na dostępność klientów. Starszy aktywny edytor ręcznego zlecenia mówi, że grafik i nieobecności nie są sprawdzane. Serwer rzeczywiście uwzględnia oba mechanizmy. | Opisy powinny odpowiadać aktualnym zasadom, aby użytkownik mógł zrozumieć odmowę zapisu. | B, K, T. provider-employee-form-page.tsx, provider-job-editor.tsx i dashboard/staffing.ts. |

## Odtworzone przykłady o największym znaczeniu

**Ręczne zamówienie po zapisie**

1. Utworzono usługę ze stawką 3 zł/m² oraz dodatkiem „Mycie okien” za 30 zł.
2. Przez formularz ręcznego zamówienia wybrano 80 m² i jedno mycie okien.
3. Zapisano cenę 180 zł, pobraną z osobnej ceny usługi 150 zł i dodatku 30 zł. Konfiguracja powierzchniowa dawałaby 270 zł.
4. Po otwarciu zapisanego zamówienia metraż był zastąpiony „—”, a zakładka dodatków zgłaszała brak dodatków.
5. Fakty pozostały w notatce tekstowej. Ten odczyt wymaga naprawy modelu danych i powiązania szczegółów, a nie ponownego zaprojektowania samego przycisku dodawania.

**Dane klienta dostępne w API, nieosiągalne w zwykłych szczegółach**

1. Klient zarezerwował publiczną ofertę, określił obecność osoby w lokalu i dołączył zdjęcie.
2. Wykonawca otrzymał zlecenie, a API zwróciło zdjęcie i sposób udostępnienia.
3. Otwierany normalnie `ProviderOrderDetails` nie zawiera tych informacji.
4. Komponent ze zdjęciami jest dostępny w repozytorium, ale normalna ścieżka otwierania rezerwacji go omija. Projekt wielosesyjny ma osobną działającą prezentację w edytorze.

**Zapisane zlecenia poza osią kalendarza**

1. Pracownicy mieli zapisany grafik 00–23:59.
2. API przyjęło zlecenia 06–07 i 22–23 oraz trzy wpisy wewnątrz widocznego zakresu.
3. W kalendarzu dnia widać było trzy z pięciu wpisów, w tym jeden anulowany.
4. Dwa równoległe zlecenia 12–14 były rozdzielone w widoku dnia, ale zajmowały ten sam obszar w tygodniu.

## Co działa i aktualizacja poprzednich R01–R38

Wdrożone zostały ważne fragmenty podstawowego procesu. Działają publikacja z kontrolą własności, cena publicznej oferty za metraż, czas uwzględniający obsadę, pełny zakres powierzchni oferty, automatyczne sesje, dostępność osób według usług i zmian, nieobecności, ograniczenia zespołu, ręczne projekty, bilans roboczogodzin, edycja sesji, wcześniejsze zakończenie projektu, historia projektów i wspólne opinie firmy. Oceny są oparte na rzeczywistych danych połączonej działalności. Zdjęcia klienta są zapisywane i prywatnie udostępniane przez API, przy opisanej wyżej luce w zwykłych szczegółach.

| Poprzednie punkty | Stan po ponownym sprawdzeniu |
|---|---|
| R01, R02 | Główne błędy wzoru czasu i obcinania oferty do jednej wizyty zostały usunięte. Ograniczenia globalne metrażu pozostają w A24. |
| R03, R04, R05 | Obsada, dostępność, limit zespołu i tworzenie nieobecności działają. Rotacja pracowników wymaga doprecyzowania. |
| R06 | Działają sesje, wielu pracowników, bilans i ostrzeżenia. Docelowy układ zapisanego projektu pozostaje w A15. |
| R07 | Wcześniejsze zakończenie projektu i zwolnienie przyszłych sesji działają, również po ponownym odczycie i przy konkurujących zapisach. |
| R08–R11 | Nadal aktualne w A07, A27, A34–A35 i A38. |
| R12 | Połączenie rzeczywistych opinii klienta z panelem wykonawcy zostało wdrożone. |
| R13–R22 | Pozostają częściowe braki opisane w A17–A22, A26, A28, A31 i A37–A39. Aktywacja konta już istnieje jako odrębny mechanizm. |
| R23 | Przesyłanie, wymuszanie i prywatny zapis zdjęć działają. Wykryto lukę aktywnego widoku zwykłej rezerwacji w A13. |
| R24, R25 | Projekty obsługują zmianę metrażu i godzin sesji, również końca trwającej sesji. Pełna edycja zwykłego zamówienia i ceny pozostaje w A06 i A16. |
| R26 | Publiczne rezerwacje i projekty kontrolują dostępne osoby oraz potwierdzenia obsady. Ręczne zlecenia jednosesyjne zachowują inną regułę opisaną w A10. |
| R27 | Historia projektów oraz notatki z tytułami i zdjęcia ręcznych projektów działają. Pozostałe braki opisuje A12. |
| R28, R29 | Nadal aktualne w A11 i A03. |
| R30–R37 | Nadal częściowe lub otwarte w A04, A28–A41. W grafikach działa już tworzenie nieobecności. |
| R38 | Tworzenie nieobecności, wymagane powody, numery, lista, filtry i anulowanie zostały wdrożone. |

## Punkty wymagające ustalenia lub materiałów

- Konkretne maksymalne powierzchnie dla poszczególnych usług. Dokumenty wymagają limitów, lecz nie podają liczb. Użytkownik ustalił 24 listopada ograniczenie wpisywania powierzchni w wyszukiwarce do liczb całkowitych.
- Pełna lista dodatków do każdej usługi. Zakres odsyła do osobnego dokumentu. W repozytorium przejrzano dwa główne dokumenty oraz obecną implementację dodatków.
- Zasady rotacji i wyrównywania obciążenia. O 3 zapowiada ich doprecyzowanie. Aktualny przydział wybiera pierwsze dostępne osoby posortowane identyfikatorem, więc sama dostępność działa, a równoważenie obciążenia pozostaje do ustalenia.
- Minimalna długość automatycznie planowanej sesji i maksymalna przerwa. W dokumentach 3 godziny i 2 dni pojawiają się jako przykłady. Nie należy traktować przykładowych liczb jak zatwierdzonych parametrów. Obecny model ma minimalne kwanty 15 minut i ograniczenie przerw.
- Czy cykliczność automatycznie tworzy kolejne wizyty. Warianty częstotliwości i rabaty są wymagane wprost, pełny algorytm powtarzania wymaga decyzji.
- Role pracowników, metody weryfikacji firmy i wzory KPI analiz. Dokumenty pozostawiają te fragmenty niepełne lub odsyłają do Figmy.
- Domyślny widok kalendarza. Z 27 mówi o dniu, Z 29 o tygodniu. Obecnie świeży kalendarz otwiera miesiąc, a menu opcji pozwala zapamiętać wybór w przeglądarce. Docelowy wariant wymaga ujednolicenia.
- Treści standardów, pomocy i dane kontaktowe wsparcia. Prace nad standardami, integracją map i docelową pocztą były wcześniej odłożone.
- Zasady ceny i minimalnej obsady ręcznych zleceń zewnętrznych, jeśli mają dopuszczać wyjątki od modelu opisanego dla zamówień Clingo.

Do przyszłej zmiany wyglądu potrzebna jest osobna zgoda użytkownika. Jeśli przy wdrażaniu konkretnej funkcji zabraknie projektu ekranu, obowiązuje prośba o odpowiedni widok zgodnie z AGENTS.md.

## Dowody i odtworzenie

- [Wyniki przebiegu 22 widoków i prób API](../tmp/audit-provider-2026-11-24.json).
- [Skrypt audytu na odrębnych danych](../tmp/audit-provider-2026-11-24.cjs).
- [Zrzut kalendarza dnia](../tmp/provider-audit-day.png).
- [Zrzut listy zamówień przy szerokości 390 px](../tmp/provider-audit-mobile.png). W tym widoku szerokość dokumentu wynosiła 390 px przy takim samym rozmiarze ekranu. Nie stwierdzono poziomego przepełnienia tej konkretnej próby.
- Log 103 testów znajduje się w `../../../tmp/provider-audit-2026-11-24-tests.log`.
- Log pełnego ręcznego projektu znajduje się w `../../../tmp/provider-audit-manual-project-2026-11-24.log`.
- Log wcześniejszego zakończenia projektu znajduje się w `../../../tmp/provider-audit-completion-2026-11-24.log`.

Kontrole nie zmieniały plików UI. Różnice obecne wcześniej w drzewie roboczym należą do poprzednich zadań. Testy uruchomiły lokalny Docker, bazę, API i panel wykonawcy. Materiały dowodowe w katalogach tmp są lokalnymi plikami roboczymi.
