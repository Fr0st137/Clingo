# Audyt działania strony głównej Clingo

## Stan po naprawach, 25 listopada 2026

Wdrożono poprawki dziesięciu ustaleń. Poniższa część audytowa opisuje stan sprzed tych zmian.

| ID | Status | Zmiana |
| --- | --- | --- |
| H01 | Naprawione w kodzie, regresja przechodzi | Wspólna normalizacja dawnych polskich, dotychczasowych angielskich i publikowanych identyfikatorów. Wycena oraz profil używają rzeczywistego ID danej oferty. Filtry tablicy porównują równoważne dodatki. Zapisanych ofert i zamówień nie migrowano. |
| H02 | Naprawione, test przeglądarkowy na danych kontrolowanych | Nagłówek `/` i `/home` korzysta z istniejącego komponentu wyszukiwania wykonawców: podpowiedzi z API, klawiatura i otwarcie profilu. |
| H03 | Naprawione, test przeglądarkowy na danych kontrolowanych | Ikony zalogowanego użytkownika otwierają zamówienia, ulubione lub czat. Gość zachowuje popup z logowaniem do właściwego celu. |
| H04 | Naprawione, regresja i test przeglądarkowy | Na stronie głównej dodatki wymagają usługi. Błąd oznacza pole i prosi o wybór. Lista wynika z opublikowanych ofert danego rodzaju; zmiana usługi czyści zaznaczenia. Filtry dodatków na tablicy bez wybranego rodzaju nadal są obsługiwane. |
| H05 | Otwarte, brak projektu i treści | Użytkownik potwierdził w tej sesji, że nie ma tych elementów. Nie tworzono zastępczych ekranów ani fikcyjnych treści. Odnośniki i istniejący ekran standardów wymagają osobnego wdrożenia. |
| H06 | Naprawione, test przeglądarkowy | Metraż 0 blokuje przejście do wyników i pokazuje komunikat oraz oznaczenie błędu. Wybór poprawnej liczby usuwa błąd. |
| H07 | Naprawione, test odtworzenia po ponownym montowaniu | Rodzaj usługi, powierzchnia, adres i ilości dodatków pozostają w bieżącej sesji karty i są odtwarzane na `/` oraz `/home`. |
| H08 | Naprawione, test przeglądarkowy | Menu wykonawców obsługuje Spację, Enter, Tab, strzałkę w dół, Escape i kliknięcie poza menu; aktualizuje `aria-expanded`. |
| H09 | Naprawione, test przeglądarkowy | Usunięto powtórzony blok malowania. Pozostało 11 unikalnych usług w trzech kolumnach komputerowego menu. |
| H10 | Naprawione w kodzie, regresja API przechodzi | Licznik wynika z widocznych opublikowanych ofert. Wiele ofert jednej działalności liczy się raz według ID konta; historyczne profile bez konta według ID profilu. Tak samo działa odczyt API i zapasowy odczyt bazy. Przy niedostępnych danych nie wyświetla się zmyślonej liczby. |
| H11 | Otwarte, brak projektu | Użytkownik potwierdził brak widoków nowych sekcji. Standardy, wyróżnieni wykonawcy, blog i stopka czekają na projekt. |
| H12 | Naprawione, test przeglądarkowy | Ograniczono wysunięcie prawej dekoracji względem szerokości okna. Brak poziomego przewijania przy 1440 i 1920 px. |

Weryfikacja napraw:

- `npm run test:homepage`: 24/24 testy, w tym zgodność wszystkich siedmiu par identyfikatorów w obu kierunkach, łączenie ilości, wycena i odtwarzanie wyboru w profilu, katalog zależny od usługi oraz licznik działalności.
- `npm run verify:homepage-ui`: osiem grup kontroli w Chrome, rzeczywiste komponenty React i skrypt formularza, przechwycone odpowiedzi testowe i zamockowana nawigacja; bez połączenia z rzeczywistym API lub bazą. Wyniki: `tmp/homepage-repairs-ui.json`. Brak błędów JavaScript.
- `npm run build:api`, kontrola TypeScript frontendu oraz kontrola składni `main.js` przechodzą.
- `npm run build:web`: kompilacja i walidacja typów przeszły. Pełny build zatrzymuje się podczas generowania istniejącej strony `/chat`, ponieważ środowisko odmawia połączenia `127.0.0.1:55432` (`EACCES`). Dostęp do podglądu na `localhost:3000` także jest blokowany. Nie potwierdzono zatem w tej sesji pełnej ścieżki na rzeczywistych ofertach i sesji API.

Widok mobilny oraz wcześniej odłożone mapy i wycena dojazdu pozostają poza zakresem tych napraw.

## Audyt przed naprawami

25 listopada 2026. Zakres obejmuje aktywne strony `/` i `/home`, wyszukiwarkę główną, nagłówek oraz przekazanie parametrów do tablicy i profilu oferty. Zgodnie z ostatnią dyspozycją użytkownika raport i kolejność napraw dotyczą wersji komputerowej. Widok mobilny pozostaje odłożony.

Najważniejszy problem dotyczy integracji dodatków: wybranie mycia okien na stronie głównej ukrywa nową ofertę wykonawcy, który oferuje tę czynność. Wyszukiwanie wykonawcy po nazwie w nagłówku strony głównej również nie działa. Podstawowe wyszukiwanie bez dodatków poprawnie znajduje nowo opublikowaną ofertę i otwiera ją z wybraną usługą, adresem i metrażem.

Potwierdzono 12 ustaleń: dwa P1, siedem P2 i trzy P3. Część stanowi brakujące elementy zakresu, a część błędy istniejących funkcji. Nie zmieniano kodu aplikacji, UI ani danych użytkownika.

## Potwierdzone ustalenia

Dowody: B oznacza rzeczywisty test Chrome, A rzeczywiste API i dane lokalnego PostgreSQL, K odczyt kodu aktywnej strony. Priorytet określa proponowaną kolejność napraw.

| ID | Priorytet | Co nie działa | Skutek i dowód |
| --- | --- | --- | --- |
| H01 | P1 | Strona główna i panel wykonawcy używają różnych identyfikatorów tych samych dodatków. | Oferta testowa dla Warszawy i 100 m² jest widoczna bez dodatków. Po wybraniu „Mycie okien” znika, mimo że wykonawca ma je włączone. Strona wysyła `window-cleaning`, a publikacja zapisuje `windows`. Użycie `windows:1` przywraca ofertę; rzeczywista wycena wynosi 230 zł. B, A, K. |
| H02 | P1 | Wyszukiwanie wykonawcy po nazwie w nagłówku strony głównej nie ma obsługi. | Wpisanie nazwy istniejącej firmy nie wywołuje zapytania ani podpowiedzi. Enter ponownie otwiera stronę główną i czyści pole. Ta sama nazwa na tablicy powoduje zapytanie i pokazuje oferty firmy. B, A, K. |
| H03 | P2 | Popupy na stronie głównej ignorują stan zalogowania. | Sesja otwiera `/zamowienia` poprawnie, ale po powrocie na `/` wszystkie trzy ikony nadal pokazują „Zaloguj się”. Ulubione i czat nie prowadzą bezpośrednio do odpowiedniego obszaru konta. Dotyczy również `/home`. B, K. |
| H04 | P2 | Dodatki można wybrać bez rodzaju usługi; katalog i zaznaczenia nie dostosowują się do jego zmiany. | Bez usługi można otworzyć dziesięć dodatków do sprzątania. Brak wymaganego sygnału błędu pola. Po wybraniu mycia okien i zmianie usługi na malowanie nadal pozostaje ta sama lista i licznik 1. B, K. Powiązane z wcześniejszym K16 i katalogiem wykonawcy A18. |
| H05 | P2 | Linki „Jak to działa?” i „Standardy usług Clingo” prowadzą na `/`. | Kliknięcie nie otwiera pomocy ani standardów. Bezpośrednie wejście gościa na `/standardy-uslug` przekierowuje do logowania; kod tego ekranu renderuje opinie zamiast dokumentu standardów. B dla odnośników i przekierowania, K dla treści docelowego ekranu. Wcześniejsze K10 i K20 nadal mają zastosowanie. |
| H06 | P2 | Wyszukiwarka przyjmuje metraż 0 i nie wyjaśnia błędu. | `area=0` trafia do tablicy, gdzie pole zostaje wyczyszczone. Nowa oferta jest wyceniana według swojego minimum, w teście 1 m² i 2 zł, bez informacji o odrzuceniu podanego zera. B, K. Nie jest to potwierdzenie możliwości zamówienia usługi dla 0 m². |
| H07 | P2 | Powrót z wyników kasuje ustawienia wyszukiwarki głównej. | Po ścieżce strona główna → tablica → oferta → Wstecz → Wstecz pola rodzaju usługi, metrażu i adresu są puste. Użytkownik musi powtórzyć konfigurację. B, K. |
| H08 | P2 | Menu „Dla Wykonawców” nie otwiera się z klawiatury. | Ustawienie fokusu na przycisku i naciśnięcie Spacji nie udostępnia odnośników. Rozwinięcie jest obsługiwane przez CSS `:hover`, bez odpowiadającej obsługi przycisku i fokusu. B, K. |
| H09 | P3 | Kategoria „Malowanie powierzchni” jest zduplikowana. | Menu zawiera dwa identyczne bloki z tymi samymi czterema opcjami. B, K. Usunięcie powtórzonego bloku zmieni układ, więc nie zostało wykonane. |
| H10 | P3 | Liczba specjalistów jest wpisana na stałe. | „12 348” pochodzi bezpośrednio z szablonu i nie jest obliczane z opublikowanych działalności ani ofert. B, K. |
| H11 | P2, brak zakresu | Strona kończy się na wyszukiwarce. | Brakuje opisanej informacji o standardach, wyróżnionych wykonawców, kategorii blogowych i stopki. Brak kafelków ofert na samej stronie głównej jest częścią tego braku; obecnie oferty są dostępne na tablicy po wyszukaniu. B, K; zakres s. 12. |
| H12 | P3 | Przy szerokości komputerowej 1440 px strona przewija się poziomo. | Dokument ma szerokość 1458 px i można przesunąć go o 18 px. Prawa grafika dekoracyjna wychodzi do 1458 px. Przy 1920 px problem nie wystąpił. B, K. Nie korygowano stylów. |

## Przyczyna ukrywania ofert przez dodatki

Strona główna ma stały katalog dziesięciu dodatków. Siedem identyfikatorów różni się od identyfikatorów katalogu publikowanego przez panel:

| Czynność | Strona główna | Publikacja wykonawcy |
| --- | --- | --- |
| Mycie okien | `window-cleaning` | `windows` |
| Lodówka | `fridge-cleaning` | `fridge` |
| Piekarnik | `oven-cleaning` | `oven` |
| Okap | `hood-cleaning` | `hood` |
| Wnętrze szafy | `wardrobe-inside` | `wardrobe` |
| Wnętrze szafek | `cabinet-inside` | `cabinets` |
| Kuweta | `litter-box` | `litter` |

Wspólne identyfikatory mają naczynia, prasowanie i mikrofalówka. Obecna normalizacja dawnych linków nie łączy obu powyższych zestawów. Tablica odrzuca ofertę, gdy nie potrafi wycenić dodatku o przesłanym identyfikatorze. Naprawa musi zachować zgodność starszych ofert, linków i zapisanych zamówień. Bezpłatne ceny z naprawy A19 działają w samej konfiguracji i rezerwacji; H01 jest osobnym błędem przekazywania wyboru ze strony głównej.

## Co działa w sprawdzonym przebiegu

- Wyszukiwanie rodzaju usługi, 100 m² i adresu w Warszawie znajduje nową ofertę opublikowaną z własnej działalności testowej.
- Otwarcie oferty z tablicy zachowuje usługę, metraż i adres w adresie strony; profil odtwarza 100 m².
- Trzy popupy gościa pokazują właściwy tytuł i odnośnik logowania z odpowiednim celem. Escape je zamyka. Po ustaniu animacji popup mieści się w sprawdzonym widoku komputerowym.
- „Moje konto” dla gościa prowadzi do logowania z powrotem do zamówień. „Zostań Wykonawcą” przekazuje do rejestracji panelu wykonawcy.
- Czyszczenie lokalizacji usuwa wpis. Pole metrażu nie pozwala zachować przecinka ani kropki; wklejony zapis ułamkowy jest odrzucany.
- Nie wystąpiły błędy JavaScript, nieudane żądania sieciowe ani uszkodzone obrazy w zakończonym przebiegu komputerowym.

## Elementy wcześniej odłożone

Pole lokalizacji nadal nie pobiera podpowiedzi prawdziwych adresów z map i nie prosi o pozycję przeglądarki. Pokazuje wpisany tekst oraz opcję jego wyszukania. Rzeczywisty zasięg i cena dojazdu pozostają częścią K03 i otwartej części K02. Poprzedni raport dokumentuje odłożenie integracji map i dojazdu na prośbę użytkownika; nie traktowano tego jako nowej regresji ani nie uruchamiano płatnych usług mapowych.

Uzupełnienie brakujących sekcji H11 wymaga odpowiednich projektów i zgody na zmianę UI. Przy wdrożeniu trzeba uzyskać brakujące widoki z Figmy, zgodnie z AGENTS.md. W tym audycie nie projektowano zastępczych ekranów.

## Kolejność napraw

Najpierw H01 i H02, ponieważ utrudniają odnalezienie prawidłowej oferty. Następnie H03, H04, H06 i H07, aby konto i konfiguracja wyszukiwania zachowywały się spójnie. H08 dotyczy obsługi istniejącego przycisku. H05 zależy także od dostępności właściwych treści i ekranu standardów. Zmiany układu i nowe sekcje z H09, H11 oraz H12 pozostają do osobnej decyzji użytkownika.

## Weryfikacja i źródła

Chrome 1440 × 1000 i 1920 × 1000, lokalne API na porcie 4000, strona na 3000 i PostgreSQL na 55432. Utworzono odrębne konto, działalność, pracownika i dwie opublikowane oferty; własne dane testowe usunięto po sprawdzeniu. Nie modyfikowano wcześniejszych kont ani zamówień. Wyniki odnoszą się do wersji lokalnej.

21 istniejących testów wyszukiwania wykonawcy, filtrowania katalogu, wyceny i parametrów oferty przeszło. Odtworzenie H01 i H02 wykonano dodatkowo na aktywnej stronie głównej oraz ofertach zapisanych przez rzeczywiste API.

- Przebieg komputerowy: `tmp/audit-homepage-2026-11-25.cjs`, wyniki `tmp/audit-homepage-2026-11-25.json`.
- Kontrola przewijania i obrazów: `tmp/audit-home-desktop-geometry.cjs`, wyniki `tmp/homepage-desktop-geometry.json`.
- Testy: `provider-search.test.cjs`, `catalogue-search.test.cjs`, `catalogue-quote.test.cjs`, `offer-request.test.cjs` w katalogu `scripts`.
- [Zakres Clingo.pdf](../../../Zakres%20Clingo.pdf), s. 11–12: nagłówek, wyszukiwanie po nazwie, rodzaje usług, dodatki i sekcje strony głównej.
- [Szablon nagłówka i strony](../apps/web/public/clingo-homepage/index.html:39), [obsługa dodatków](../apps/web/public/clingo-homepage/main.js:46), [obsługa popupów](../apps/web/public/clingo-homepage/main.js:311).
- [Inicjalizacja strony głównej](../apps/web/components/homepage-client.tsx:23), [działająca wyszukiwarka pozostałych stron](../apps/web/components/provider-name-search.tsx:53).
- [Publikacja identyfikatorów dodatków](../apps/api/src/provider/provider-offer-publication.ts:41), [normalizacja dawnych linków](../apps/web/lib/add-on-selection.ts:1), [wycena katalogu](../apps/web/lib/catalogue-quote.ts:5), [filtrowanie wyników](../apps/web/components/board-interactive-view.tsx:185).
- [Wcześniejszy raport klienta](raport-strona-klienta-zakres-2026-11-05.md) z aktualizacjami dotyczącymi napraw i odłożonych prac.
