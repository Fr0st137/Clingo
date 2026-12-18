# Audyt działania panelu wykonawcy Clingo

26 listopada 2026. Zakres: wersja komputerowa panelu wykonawcy w `apps/provider`, aktywne komponenty, obsługujące je API i zgodność funkcjonalna z dokumentami projektu. Audyt nie obejmuje napraw. Kod aplikacji i dane użytkowników nie były zmieniane.

Najważniejsze nadal otwarte problemy to niewidoczne i nakładające się zlecenia w kalendarzu, brak informacji o wejściu do lokalu i zdjęć klienta w zwykłych szczegółach, niepełna obsada ręcznych zamówień oraz brak anulowania przyjętego ręcznego projektu. Osobną grupą są niewdrożone moduły komunikacji, rozliczeń i abonamentu.

Zachowano numerację wcześniejszego [audytu z 24 listopada](audyt-wykonawcy-2026-11-24.md). Z jego 44 punktów siedem jest naprawionych w aktualnym kodzie, 37 pozostaje otwartych co najmniej częściowo. Dodano A45 i A46. Łącznie raport zawiera **39 otwartych ustaleń**. Nie oznacza to 39 awarii: zestawienie oddziela błędy, braki zakresu, częściowe wdrożenia i prace odłożone.

## Sposób badania i ograniczenia

| Oznaczenie | Co rzeczywiście sprawdzono |
| --- | --- |
| K | Aktualny kod podłączonego ekranu oraz odpowiednie usługi i kontrolery API. |
| T | Istniejące testy automatyczne lub bezpośrednie wywołanie aktywnej funkcji obliczeniowej. |
| BF | Chrome, rzeczywiste komponenty React i lokalne zasoby, z przechwyconymi syntetycznymi odpowiedziami danych. Nawigacja Next.js jest zastąpiona rejestrowaniem celu. To nie jest test działającego serwera Next.js ani rzeczywistego API. |
| Z / O | Fizyczny numer strony odpowiednio w `Zakres Clingo.pdf` i `Zamówienia Clingo.pdf`, licząc od 1. |

P1 oznacza problem podstawowego procesu realizacji zlecenia, danych lub komunikacji. P2 oznacza istotną lukę albo rozbieżność funkcjonalną. P3 obejmuje komunikaty i elementy sugerujące niedostępną funkcję. Priorytet nie znosi wcześniejszego odłożenia integracji ani zależności od projektu.

**Nie uzyskano dostępu do działającej lokalnej aplikacji i bazy.** Chrome przy wejściu na `http://localhost:3001/` otrzymuje `ERR_NETWORK_ACCESS_DENIED`, a połączenia z lokalnym API i PostgreSQL są odrzucane jako `EACCES`. Nie potwierdzono w tej sesji migracji, trwałości zapisów po wylogowaniu, wysyłki poczty, działania płatności ani pełnego procesu klient → rezerwacja → wykonawca na rzeczywistych danych. Dowody A/B z wcześniejszego raportu nie są przedstawiane jako nowe testy.

Przeczytano aktualne lokalne dokumenty: część wykonawcy Z 23–39 i wymagania zwykłych zleceń oraz projektów O 3, 8–9. Dokumentację poprzednich napraw wykorzystano jako listę kontrolną, a nie zamiennik aktualnego odczytu kodu. Audyt nie jest nowym porównaniem wszystkich ekranów z Figmą, testem mobilnym, obciążeniowym ani pełnym audytem bezpieczeństwa.

## Kalendarz i otwieranie zleceń

| ID | Priorytet i rodzaj | Aktualny problem i skutek | Dowód i podstawa |
| --- | --- | --- | --- |
| A01 | P1, błąd | Widok dnia pokazuje zakres 08:00–21:00, tygodnia 08:00–20:00. Wpisy poza osią są pomijane. W próbie pięciu aktywnych zleceń widać trzy: 06:00–07:00 i 22:00–23:00 znikają. | BF, K. `DayCalendar`, `DayAppointment`, `WeekAppointment` w [kalendarzu](../apps/provider/components/provider-jobs-page.tsx). Z 28–29. |
| A02 | P1, błąd | Równoległe zlecenia różnych pracowników w tym samym dniu tygodnia dostają identyczne położenie i szerokość. Ostatni kafelek zasłania poprzedni. Dzień rozdziela kolidujące wpisy na kolumny. | BF, K. `WeekCalendar`, `WeekAppointment`. Z 29. |
| A04 | P2, brak informacji | Kafelek dnia nie pokazuje ceny ani liczby dodatków. Tydzień nie ma wymaganego podglądu lokalizacji po najechaniu; miesiąc ma tylko skrócony tytuł klienta i usługi, bez pełnego zakresu godzin, adresu i dodatków. | K, BF dla zawartości kafelków. [Kalendarz](../apps/provider/components/provider-jobs-page.tsx). Z 29. |
| A41 | P2, niespójność | `/settings/calendar` nadal zawiera wyłączone ustawienia widoku i kolorów. Menu samego kalendarza pozwala zapisać widok i kolory dwóch kategorii w przeglądarce. Ustawienia firmy nie udostępniają niezależnych dni i godzin działalności. | BF, K. [Ustawienia](../apps/provider/components/provider-settings-calendar-page.tsx), [opcje kalendarza](../apps/provider/components/provider-calendar-options.tsx). Z 38. |

A03, A05 i A44 nie są ponownie zgłaszane: anulowane i zwolnione sesje są odfiltrowywane, nawigacja rozpoznaje rezerwację oraz sesję, a najbliższe zlecenie uwzględnia aktualną godzinę. Regresje nawigacji i wyboru terminu przechodzą. Domyślny widok pozostaje decyzją produktową: Z 27 wskazuje dzień, Z 29 tydzień; świeży główny widok bez zapamiętanej preferencji otwiera miesiąc.

## Zamówienia i projekty

| ID | Priorytet i rodzaj | Aktualny problem i skutek | Dowód i podstawa |
| --- | --- | --- | --- |
| A06 | P1, brak zakresu | Publiczna zwykła rezerwacja ma zmianę statusu, terminu z zachowaniem długości i obsady. Brakuje edycji powierzchni z pytaniem o przeliczenie ceny, częstotliwości, niezależnego końca oraz dopisywania pozycji cenowych i dodatków po zapisie. | K. [Szczegóły](../apps/provider/components/provider-order-details.tsx), [kontroler rezerwacji](../apps/api/src/provider/provider-bookings.controller.ts). O 3, Z 30–31. |
| A07 | P1, brak zakresu | Brakuje rozliczenia zapisanego zamówienia, późniejszego rabatu i wystawiania faktur VAT/Pro forma. Zapisanie danych do faktury w ręcznym zamówieniu nie wystawia dokumentu. | K, BF dla dostępnych akcji. Szczegóły zlecenia i kontrolery. Z 29–32, O 3 i 8. |
| A08 | P2, częściowo naprawione | Cena ręcznego zamówienia jest już przeliczana według powierzchni. Pozostał niezależny domyślny czas z `offer.durationMinutes`: zmiana metrażu nie ustawia go na podstawie wydajności i obsady. W próbie 80 m² i sugerowanych dwóch osób nadal jest 09:00–10:00; model powierzchniowy tej samej konfiguracji daje 75 minut. Godziny można poprawić ręcznie. | BF, T, K. `selectOffer` w [formularzu](../apps/provider/components/provider-single-order-editor.tsx), [model powierzchniowy](../apps/api/src/dashboard/area-pricing.ts). Nie powtarza się wcześniejszy błąd ceny 180 zamiast 270 zł. |
| A10 | P1, rozbieżność obsady | Ręczne zamówienie jednosesyjne dochodzi do podsumowania bez pracownika, choć sugerowana obsada wynosi dwa. Formularz ma jedno `employeeId`; walidacja nie wymaga przypisania ani potwierdzenia mniejszej ekipy. API dopuszcza `null`. | BF, K. Formularz, [model wejścia](../apps/api/src/provider/provider-jobs.input.ts), [zapis](../apps/api/src/provider/provider-jobs.service.ts). O 3 wymaga minimum jednej osoby. Wyjątek dla zewnętrznych zleceń wymaga ustalenia. |
| A11 | P2, brak wyboru | Brakuje opcji, czy ręczne zewnętrzne zlecenie ma rezerwować dostępność. Wczytanie wpisu bez pracownika oznacza `employeeIds: null`, a `freeEmployees` traktuje go jako blokadę każdej osoby. | K. [Obsada](../apps/api/src/dashboard/staffing.ts). Z 28. Nie wykonywano nowej rezerwacji w bazie. |
| A12 | P2, częściowo | Historia zwykłego zamówienia nadal pokazuje wersję i status zamiast listy zmian. Dla zwykłej rezerwacji nie ma własnych notatek i zdjęć; ręczne zlecenie ma pojedynczą notatkę, a projekty mają osobne bogatsze funkcje. | BF, K. [Szczegóły](../apps/provider/components/provider-order-details.tsx), [historia](../apps/provider/components/provider-order-history-dialog.tsx). Z 30–33, O 3. |
| A13 | P1, luka aktywnego widoku | Normalnie otwierany `ProviderOrderDetails` nie pokazuje sposobu udostępnienia lokalu ani zdjęć klienta, choć typ zlecenia i API obsługują te dane. Starszy komponent `ProviderBookingDetails` zawiera prezentację, ale zwykła ścieżka otwarcia go omija. | BF: wejście z jedną fotografią i `accessMethod`, brak prezentacji w drawerze. K: [wybór komponentu](../apps/provider/components/provider-job-editor.tsx), szczegóły, kontroler rezerwacji. Z 15–16. |
| A14 | P1, brak operacji | Przyjęty ręczny projekt nie ma anulowania jako całość. Szczegóły sesji chowają „Odwołaj”, edytor projektu oferuje zakończenie, a odrzucenie zgłoszenia dotyczy etapu oczekiwania. Zakończenie nie zastępuje anulowania. | K. [Projekt](../apps/provider/components/provider-project-editor.tsx), [kontroler projektu](../apps/api/src/provider/provider-projects.controller.ts), [akcje zgłoszenia](../apps/api/src/provider/provider-multi-orders.service.ts). Z 32, O 8–9. |
| A15 | P2, częściowo | Tworzenie ręcznego projektu ma planer. Edycja zapisanego projektu nadal jest formularzem sesji, bez docelowego tygodniowego zestawienia sesji projektu i innych zleceń oraz kompletnego panelu danych. | K. [Planer](../apps/provider/components/provider-manual-project-page.tsx), edytor projektu. Z 31–33. Samo planowanie i edycja sesji istnieją. |
| A16 | P1, brak zakresu | Po zapisie projektu można zmieniać metraż i sesje, lecz nie ma pełnej późniejszej edycji rabatu, dodatków, własnych pozycji i danych fakturowych. Zmiana metrażu zachowuje uzgodnioną cenę zamiast udostępniać pełną decyzję cenową. | K. Edytor projektu i kontrakt jego zapisu. Z 31–32, O 8. |

A09 jest naprawione w kodzie: uporządkowane dane ręcznego zamówienia obejmują powierzchnię, ilości dodatków, rabat, własne pozycje i dane fakturowe, a zapis zachowuje ich migawkę. Testy tego modelu przechodzą. Aktualnego stanu migracji lokalnej bazy nie można było sprawdzić.

## Usługi, publikacja i zasięg

| ID | Priorytet i rodzaj | Aktualny problem i skutek | Dowód i podstawa |
| --- | --- | --- | --- |
| A17 | P2, częściowo | Formularz ogłoszenia i uprawnienia usług pracownika nadal używają czterech szerokich kategorii. Katalog publiczny rozpoznaje część podtypów po tytule i kategorii, ale panel nie ma pełnego jawnego wyboru podtypów wymaganych w zakresie. Własny tytuł nie zastępuje kompletnego modelu usługi. | K. [Kategorie](../apps/provider/lib/provider-offers.ts), [pracownicy](../apps/provider/lib/provider-client.ts), [dopasowanie katalogu](../apps/api/src/dashboard/catalogue-search.ts). Z 34–35. |
| A18 | P2, rozbieżność | Konfiguracje mycia i malowania nadal bazują na wspólnym domyślnym katalogu dodatków sprzątania. Można tworzyć własne dodatki do ogłoszenia, mimo że zakres przewiduje ustalony katalog dla rodzaju usługi. | K, BF dla konfiguracji. [Konfiguracja](../apps/provider/components/provider-service-config-page.tsx), [walidacja](../apps/api/src/provider/provider-offers.input.ts). Z 25–27. Potrzebny pełny katalog dodatków. |
| A20 | P2, brak zakresu | Jest jeden rabat cykliczny. Publikacja tworzy `once` i opcjonalnie `weekly`, bez osobnych wariantów miesięcznego i dwutygodniowego oraz ich rabatów. Brakuje osobnego ustawienia regularnego powtarzania dodatków. | K. [Publikacja](../apps/api/src/provider/provider-offer-publication.ts), konfiguracja. Z 25–26. Automatyczne tworzenie kolejnych wizyt jest odrębną decyzją. |
| A21 | P2, częściowo | Odkurzacz jest przełącznikiem i informacją w standardzie. Nie ma pełnego wariantu płatnego przywiezienia ani jego naliczenia klientowi. | K. `vacuumIncluded` w konfiguracji i publikacji. Z 25–26. |
| A22 | P2, brak zakresu | Brakuje odrębnej konfiguracji lat i opisu doświadczenia oraz języków firmy. Publikacja zachowuje stare dane lub „Nie podano”. | K, BF dla formularza. Konfiguracja i publikacja. Z 14, 25–27. |
| A23 | P2, niedostępna akcja UI | Karta istniejącej usługi prowadzi do konfiguracji z podglądem, szkicem i publikacją. Brakuje osiągalnej akcji archiwizacji/usunięcia. Edytor statusu istnieje, ale jest otwierany z listy dla nowej usługi. Wycofanie publikacji do szkicu jest dostępne i nie jest archiwizacją. | BF, K. [Lista](../apps/provider/components/provider-services-page.tsx), konfiguracja. Z 34. |
| A24 | P2, do ustalenia | „Bez limitu” nadal oznacza wspólny pułap 10 000 m². Nie ma niezależnych limitów konkretnych usług; limit 12 przedziałów jest wspólny. Nie określono docelowych liczb w dokumentach, więc nie należy ich wymyślać. | K. Walidacja konfiguracji, publikacja. Z 2–3 i 24–27, O 1. |
| A25 | P2, rozbieżność | „Dodaj przedział” po końcowym „Bez limitu” jest aktywne i automatycznie zawęża poprzedni przedział. W próbie 1–bez limitu zmieniło się w 1–100 i 101–bez limitu. | BF, K. `addTier` w konfiguracji. Z 3 wymaga blokady kolejnego przedziału po wariancie bez limitu. |
| A26 | P2, odłożone materiały | Wymagana akceptacja prowadzi do `/standardy-uslug`, gdzie klient nadal ma ekran opinii. Tekst odnośnika jest wspólnym standardem sprzątania mieszkań także dla pozostałych kategorii. | K, BF dla celu linku. Konfiguracja i `apps/web/app/standardy-uslug/page.tsx`. Brak właściwych treści/projektów; nie tworzono zastępstwa. |
| A27 | P1, odłożona integracja | Promień i cena kilometra są zapisywane, ale wyszukiwanie porównuje miejscowość i nie rozlicza rzeczywistej drogi. Walidacja promienia kończy się na 100 km, podczas gdy opisy planów przewidują też 200/300 km. | K. [Lokalizacja](../apps/api/src/provider/provider-location.input.ts), [zasięg](../apps/api/src/dashboard/service-area.ts), publikacja. Z 23–27 i 38. Mapy i dojazd pozostają wcześniej odłożonym zadaniem. |

A19 nie jest już otwarte: dodatki za 0 zł przechodzą walidację oraz testy wyceny i zapisu. Naprawa identyfikatorów dodatków strony głównej nie rozwiązuje A18, czyli braku docelowego katalogu dla różnych usług.

## Pracownicy, grafiki i klienci

| ID | Priorytet i rodzaj | Aktualny problem i skutek | Dowód i podstawa |
| --- | --- | --- | --- |
| A28 | P2, brak zakresu | Zdjęcie pracownika, utworzenie konta, zaproszenie i wybór uprawnień nadal są niedostępne. Rekord pracownika nie jest kontem użytkownika. | BF, K. [Formularz pracownika](../apps/provider/components/provider-employee-form-page.tsx). Z 34–35. Dokładne role wymagają ustalenia. |
| A29 | P2, częściowo | Edycja zmiany z konkretnej daty prowadzi do edycji całego wzorca tygodnia, a nie wyjątku tej daty. „Skopiuj na inne dni” jest wyłączone. Nieobecności są osobnym działającym mechanizmem. | BF, K. [Grafiki](../apps/provider/components/provider-work-schedules-page.tsx), [daty i sumy](../apps/provider/lib/provider-schedule.ts). Z 35–36. |
| A30 | P2, rozbieżność | „Pobierz” generuje CSV zamiast wymaganego PDF. W aktualnej próbie pobrano `grafik-2026-11-26.csv`. | BF, K. Grafiki. Z 36. |
| A31 | P2, częściowo | Firma nie ma pełnego zapisu zdjęcia profilowego i niezależnych dni/godzin otwarcia rezerwacji. Dostępność wynika z grafików pracowników. | K, BF dla ustawień. [Ustawienia danych](../apps/provider/components/provider-settings-data-page.tsx), [model konta](../apps/api/src/provider/provider.entity.ts). Z 24, 38–39. |
| A33 | P2, brak zakresu | Kartoteka ma kontakt, adres i jedną notatkę. Brakuje stałego rabatu, danych do faktury, osobnego numeru mieszkania, nieobecności klienta i notatek z tytułami. | K, BF. [Kartoteka](../apps/provider/components/provider-clients-page.tsx), [encja](../apps/api/src/provider/provider-clients.entity.ts). Z 33–34. |
| A43 | P3, nieaktualny komunikat | Formularz pracownika twierdzi, że grafik nie zmienia dostępności klientów. Ręczny edytor zlecenia twierdzi, że grafik i nieobecności nie są uwzględniane, choć serwer je sprawdza. | K, BF dla formularza, T dla reguł obsady. Formularz pracownika, [edytor](../apps/provider/components/provider-job-editor.tsx), `staffing.ts`. |
| A46 | P2, nowy błąd ochrony zmian | Niezapisany formularz pracownika ostrzega przy zamknięciu karty i własnym przycisku Powrót, ale pomija boczną nawigację Next.js. Kliknięcie „Twoje usługi” może porzucić zmiany bez ostrzeżenia. | BF: zmiana imienia, kliknięcie bocznego linku, zero potwierdzeń i cel `/services`. K: formularz rejestruje tylko `beforeunload` i własny link, bez wspólnej ochrony linków. |

A32 nie jest ponownie zgłaszane: kod rezerwacji tworzy/powiązuje kartotekę klienta, a klient ma trwałe powiązanie z historią. Testy powiązań, zgodności starszych danych i izolacji kont przechodzą. Nie sprawdzono ponownie wykonania migracji w lokalnej bazie.

## Komunikacja, rejestracja i konto

| ID | Priorytet i rodzaj | Aktualny problem i skutek | Dowód i podstawa |
| --- | --- | --- | --- |
| A34 | P1, brak wdrożenia | Czat nadal przedstawia przykładowe rozmowy. Pole wiadomości, wyszukiwanie i wysłanie są elementami graficznymi. Nie ma rzeczywistego procesu rozmowy ze stroną zamówienia ani listy ostatnich rozmów z nagłówka. Ekran jest oznaczony jako podgląd. | BF, K. [Czat](../apps/provider/components/provider-chat-page.tsx), nagłówek. Z 33 i 38, O 3. |
| A35 | P1, brak/odłożone | Dzwonek nie ma obsługi. Nie ma centrum, filtrów i archiwum powiadomień ani transakcyjnej wysyłki email/SMS po zmianie zlecenia. Preferencje nie obejmują przypomnienia o kończącym się czasie akceptacji projektu. | BF, K. [Nagłówek](../apps/provider/components/provider-shell.tsx), [preferencje](../apps/provider/lib/provider-settings.ts). Z 37–38. Aktywacja email jest odrębną wdrożoną funkcją, a nie dowodem wysyłki powiadomień. |
| A36 | P2, brak materiałów | Pomoc pokazuje krótką instrukcję, bez pełnej strony wsparcia i kompletu właściwych danych kontaktowych. | K. `ProviderSidebar` w nagłówku/szkielecie. Z 37. Wymaga treści i kontaktu od użytkownika. |
| A37 | P1, częściowo | Rejestracja nadal zbiera email, hasło i nazwę działalności, bez pełnych etapów administracyjnych, NIP-u, osoby kontaktowej, potwierdzenia hasła, planu i płatności. Wznowienie aktywacji istnieje; wznowienie całego opisanego onboardingu i subskrypcji nie. | K, T. [Logowanie](../apps/provider/components/provider-login-page.tsx), mechanizm aktywacji. Z 23–24. Nie powtarza się wcześniejszego stwierdzenia o braku aktywacji: kod czterocyfrowy i ponawianie są już wdrożone, a domyślna reguła wymaga weryfikacji. |
| A38 | P1, brak wdrożenia | Plan, karta i faktury są przykładowe. Zmiana planu, anulowanie abonamentu i pobieranie faktur nie mają kompletnego procesu; zapis nowej karty jest wyłączony. Brakuje rzeczywistego odnawiania, reakcji na nieudaną płatność, limitów i podbić powiązanych z planem. | BF, K. [Abonament](../apps/provider/components/provider-payment-methods-page.tsx), [zmiana karty](../apps/provider/components/provider-change-card-dialog.tsx), [przycisk](../apps/provider/components/provider-payment-button.tsx). Z 23–24, 38. |
| A39 | P2, brak zakresu | Po utworzeniu działalności nie ma docelowego samouczka pierwszego ogłoszenia i konfiguracji. | K. Rejestracja i sesja panelu. Z 39. |
| A40 | P2, częściowo | Brakuje zmiany i potwierdzenia emaila logowania, potwierdzenia telefonu oraz usunięcia konta. Eksport obejmuje dane profilu, login, preferencje i pracowników, lecz nie kartotekę, oferty, zlecenia, opinie i nieobecności. | K, BF dla ustawień. [Serwis ustawień](../apps/api/src/provider/provider-settings.service.ts). Z 38. Pełny zakres eksportu i zasady usunięcia przy zobowiązaniach wymagają decyzji. |
| A45 | P3, nowy brak działania | „Szukaj” w nagłówku wygląda jak wyszukiwarka, ale jest `div` ze `span`, bez pola i obsługi wpisywania. Nie da się tam wyszukać danych panelu. Docelowy zakres wyszukiwania wymaga ustalenia. | BF, K. `ProviderHeader` w `provider-shell.tsx`. Nie dotyczy działających wyszukiwarek poszczególnych modułów. |

## Analizy i potwierdzone wcześniejsze naprawy

A42 jest naprawione: funkcje analiz uwzględniają każdą przypisaną osobę, a nie wyłącznie pierwszą. Wartość zlecenia przypisana do uczestniczącej osoby nie jest rozliczeniem jej wynagrodzenia. Przychód firmy jest liczony jednokrotnie, a statystyki osobowe nie powinny być sumowane jako niezależny przychód. Docelowe KPI i zasady podziału wartości pozostają do ustalenia, ponieważ Z 37 odsyła do późniejszego opisu.

| Punkt | Stan aktualnego kodu i testów |
| --- | --- |
| A03 | Anulowane wpisy oraz terminy zwolnione po zakończeniu projektu są odfiltrowywane z aktywnego kalendarza. |
| A05 | `jobDetailsHref` buduje właściwy cel dla ręcznego zlecenia oraz rezerwacji i jej sesji. |
| A09 | Parametry ręcznego zamówienia są zapisywane jako uporządkowana migawka i zachowywane przy edycji. |
| A19 | Cena dodatku równa 0 zł jest poprawna; zachowane są ilości i czas pracy. |
| A32 | Rezerwacja tworzy/powiązuje kartotekę, historia nie opiera się wyłącznie na edytowalnym emailu kontaktowym. |
| A42 | Filtry i rankingi analiz uwzględniają dalszych członków zespołu. |
| A44 | Najbliższe zlecenie uwzględnia aktualną godzinę oraz koniec trwającego wpisu. |

Próba formularza dodatkowo potwierdza naprawioną część cenową A08: 80 m² po 3 zł daje 240 zł, a nie bazową cenę starego szkicu. Nadal otwarty jest opisany wyżej domyślny czas.

## Odtworzone przykłady

### Niewidoczne i zasłonięte zlecenia

1. Do rzeczywistych komponentów kalendarza przekazano pięć aktywnych wpisów tego samego dnia oraz jeden anulowany. Grafik syntetycznych pracowników obejmuje 00:00–23:59.
2. Wpisy 06:00–07:00 i 22:00–23:00 nie mają kafelków dnia i tygodnia. Pozostałe trzy aktywne wpisy są renderowane. Anulowany jest prawidłowo pominięty.
3. Dwa wpisy 12:00–14:00 różnych osób mają w tygodniu ten sam prostokąt: x 865,28; y 429; szerokość 126,42; wysokość 116 px przy oknie 1440 × 1000.
4. Użytkownik widzi tylko wierzchni kafelek. To problem prezentacji dostępnych danych, a nie dowód utraty rekordu w bazie.

### Informacje o wejściu do lokalu

1. Rzeczywisty komponent zwykłych szczegółów dostał zlecenie z `accessMethod: someone-present` i jedną fotografią.
2. Informacje nie są prezentowane w drawerze. Zakładka „Notatki i zdjęcia” informuje o niedostępności własnych notatek i zdjęć do rezerwacji.
3. Osobny starszy komponent zawiera prezentację tych danych. Zwykła ścieżka otwarcia w `ProviderJobEditor` wybiera inny komponent.
4. Naprawa wymaga podłączenia informacji w aktywnym widoku. Nie należy usuwać prywatnej kontroli dostępu do zdjęć w API.

### Ręczne zamówienie bez obsady

1. Usługa testowa ma 3 zł/m², wydajność 180 minut na 100 m², sugerowane dwie osoby i osobne historyczne `durationMinutes: 60`.
2. Wybrano klienta i 80 m². Formularz pokazuje sugerowane dwie osoby, lecz żadna nie jest przypisana.
3. Przejście przez „Dalej” prowadzi do podsumowania z ceną 240 zł. Brak potwierdzenia mniejszej obsady.
4. Godziny pozostają 09:00–10:00. Bezpośrednie wywołanie aktualnego modelu powierzchniowego zwraca dla tej konfiguracji 75 minut.
5. Nie wysyłano nowego zamówienia do rzeczywistego API. Dopuszczenie pustej obsady potwierdza odrębnie kontrakt zapisu i kod serwisu.

### Nawigacja z niezapisanym pracownikiem

1. Otworzono komponent dodawania pracownika i zmieniono imię.
2. Kliknięto „Twoje usługi” w bocznym menu. Zarejestrowano cel `/services` i zero wywołań potwierdzenia.
3. Ochrona `beforeunload` nie pokrywa wewnętrznej nawigacji Next.js. Własny link Powrót ma osobne potwierdzenie, dlatego zachowanie jest niespójne.

## Co przeszło i czego wyniki nie dowodzą

- `npm run build:api`: powodzenie.
- Kontrola TypeScript `apps/provider/tsconfig.json`: powodzenie.
- `npm run build:provider`: pełna produkcyjna kompilacja, kontrola typów i generowanie stron zakończone powodzeniem. Nie wymagało to rzeczywistego logowania do API.
- Zestaw 141 testów obszaru wykonawcy, projektów, historii, modeli ręcznych i opinii: **140 przeszło, 1 nie przeszedł**.
- Dodatkowe 7 testów aktywacji email i proxy logowania: **7 przeszło**. Łącznie **147/148** uruchomionych testów.
- Jedyny nieudany test to `provider-offer-media.test.cjs`, „image save decodes the file, rejects corrupt bytes and retains valid photographs”. Atrapa repozytorium nie ma `manager.transaction`, którego aktualny `ProviderOffersService.update` wymaga. Wynik wskazuje nieaktualny test, a nie potwierdzony błąd zapisu zdjęć w działającej bazie. Nie naprawiano go w audycie; zapis poprawnych zdjęć wymaga ponownego testu integracyjnego.
- W 23 kontrolowanych widokach nie wystąpiły błędy wykonania JavaScript ani alerty błędów po wczytaniu prawidłowych danych testowych. Przy 1440 px szerokość dokumentu nie przekroczyła szerokości okna. Brak overflow nie oznacza zgodności każdego elementu z Figmą.
- Czat, abonament i ustawienia kalendarza prawidłowo pokazują oznaczenie danych przykładowych. Oznaczenie nie oznacza wdrożenia procesu.
- Przechodzą testy walidacji, obsady, izolacji działalności i wersjonowania w modelach testowych. Nie zastępują nowej próby prawdziwych transakcji, równoległych zapisów, migracji i prywatnych zdjęć na PostgreSQL.

Przeglądarka objęła: `/`, `/calendar/day`, `/calendar/week`, `/orders`, `/orders/history`, `/orders/multi-session`, `/orders/multi-session/new`, `/services`, konfigurację usługi, `/clients`, `/employees`, dodawanie i edycję pracownika, `/work-schedules`, `/analytics`, `/reviews`, `/chat`, `/payment-methods`, `/payment-methods/billing`, `/settings`, `/settings/calendar`, `/settings/location`, `/settings/notifications`. Formularze szczegółów i ręcznego zamówienia sprawdzono dodatkowo. Rejestrację analizowano w kodzie i testach; nie zalicza się do tych 23 widoków BF.

## Kolejność przyszłych napraw

1. **A01, A02, A13:** dostęp do każdego zlecenia i danych potrzebnych do jego wykonania.
2. **A10, A11 i pozostała część A08:** jednoznaczne zasady obsady, blokowania terminów i domyślnego czasu ręcznego zamówienia.
3. **A14, A06, A16 i A12:** pełny cykl anulowania, edycji i historii zapisanych zamówień/projektów.
4. **A23, A25, A46:** dostępność archiwizacji, ochrona konfiguracji przedziałów i niezapisanych formularzy.
5. **A17–A22 oraz A33:** pełny model usług, dodatków i klienta po uzyskaniu wymaganej specyfikacji.
6. **A34–A40 oraz A07:** komunikacja, dokumenty, rejestracja i rzeczywisty abonament jako osobne wdrożenia z odpowiednimi projektami i integracjami. Mapy i dojazd A27 pozostają odłożone do decyzji użytkownika.

Przy przyszłych naprawach brakujących ekranów trzeba uzyskać właściwe widoki Figmy zgodnie z AGENTS.md. Audyt nie wymaga projektowania zastępstw ani ich zatwierdzania. Brak standardów i pomocniczych treści jest zależnością do dostarczenia, a nie powodem do wstrzymania napraw istniejącej logiki.

## Materiały do odtworzenia

- [Wyniki 23 widoków i konkretnych prób](../tmp/audit-provider-2026-11-26.json).
- [Skrypt przeglądarkowy z odizolowanymi danymi](../tmp/audit-provider-2026-11-26.cjs).
- [Log testów wykonawcy](../tmp/provider-audit-2026-11-26-tests.log), [log aktywacji i proxy](../tmp/provider-audit-2026-11-26-auth-tests.log), [log kompilacji panelu](../tmp/provider-audit-2026-11-26-build.log).
- Lokalne materiały robocze: `tmp/provider-audit-2026-11-26-week.png`, `tmp/audyt-2026-11-26-zakres.txt`, `tmp/audyt-2026-11-26-zamowienia.txt`.
- Źródła wymagań: `../../../Zakres Clingo.pdf`, `../../../Zamówienia Clingo.pdf`.

Przebieg nie tworzył kont, ofert ani zamówień w bazie. Zmiany aplikacji obecne przed audytem pozostawiono. Plik `next-env.d.ts` wygenerowany przez kompilację panelu przywrócono do jego stanu sprzed tej kontroli; wcześniejszej zmiany tego pliku w aplikacji klienta nie cofano.

## Aktualizacja po naprawach z 26 listopada

Tabela powyżej dokumentuje stan przed naprawami. Zamknięto A01, A02, A08, A25, A30, A43 i A46. Pozostają 32 punkty otwarte co najmniej częściowo.

| Punkt | Wynik ponownej kontroli |
| --- | --- |
| A01, A02 | Dzień i tydzień dopasowują oś do zleceń. Chrome wyświetlił wszystkie pięć aktywnych wizyt, od 06:00 do 23:00. Obie wizyty 12:00–14:00 zajęły osobne, rozłączne miejsca w tym samym dniu tygodnia. |
| A08 | Dla 80 m², wydajności 180 minut na 100 m² i sugerowanych dwóch osób formularz wyliczył 09:00–10:15 i 240 zł. Godzinę końca nadal można podać ręcznie. |
| A10, częściowo | Formularz zatrzymuje przejście do podsumowania bez pracownika. API wymaga przypisania przy tworzeniu zamówienia ze szczegółami formularza. Istniejące zlecenia oraz starszy format bez szczegółów zachowały dotychczasową obsługę. Wybór wielu osób i zasady zleceń zewnętrznych pozostają otwarte. |
| A25 | Końcowy przedział bez limitu blokuje dodawanie kolejnego. Aby dodać przedział, wykonawca najpierw wpisuje górną granicę. |
| A30 | Przycisk pobrał PDF z wybranego widoku grafiku. Parser potwierdził stronę A4 z osadzonym obrazem. Tekst grafiku jest renderowany jako obraz. |
| A43 | Istniejące opisy przy grafiku pracownika i edycji zlecenia uwzględniają faktyczne sprawdzanie dostępności. |
| A46 | Po zmianie nazwiska kliknięcie bocznego linku wywołało jedno potwierdzenie. Odrzucenie go zatrzymało nawigację. |

Kompilacja API i sprawdzenie typów panelu przeszły. W wybranym zestawie przeszło 148 ze 148 testów, po uaktualnieniu atrapy transakcji w teście zdjęć ogłoszenia. Próba w Chrome objęła 23 widoki na danych kontrolowanych. Zapis przez rzeczywiste API do PostgreSQL pozostaje niezweryfikowany.
