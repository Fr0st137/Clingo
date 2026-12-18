# Backend wiadomości

Jedna rozmowa łączy konto klienta z firmą. Otwieranie kolejnego zlecenia tej samej pary prowadzi do wspólnej historii. Wykonawca może rozpocząć rozmowę z kartoteki powiązanej z kontem Clingo. Po stronie firmy dostęp mają właściciel i administrator. Zakończenie lub anulowanie wizyty pozostawia możliwość wysyłania wiadomości.

Migracja ContactChat kopiuje historię dawnych wątków do nowych tabel. Przy wdrożeniu zatrzymaj poprzednią wersję API przed migracją, aby późniejsze zapisy nie trafiły do dawnych tabel. Po scaleniu znacznik odczytu obejmuje kolejne wiadomości aż do pierwszej wcześniej nieprzeczytanej.

Wszystkie endpointy HTTP korzystają z nagłówka Authorization z tokenem Bearer. Panel z sesją w ciasteczku HttpOnly przekazuje go przez swój serwer.

| Operacja | Endpoint i dane |
|---|---|
| Otwórz lub znajdź wątek | POST /messaging/orders/{orderId}/visits/{visitId} zwraca id |
| Otwórz z kartoteki | POST /messaging/clients/{clientId} zwraca id rozmowy |
| Kontakty | POST /messaging/contacts/customer lub /messaging/contacts/provider udostępnia w skrzynce kontakty powiązane z kontami platformy. |
| Lista | GET /messaging/threads?panel=customer&offset=0 zwraca do 50 pozycji. Panel firmy używa panel=provider. |
| Historia | GET /messaging/threads/{id}/messages zwraca do 100 ostatnich wiadomości w kolejności rosnącej |
| Starsze lub nowsze | Dodaj before lub after z numerem seq. Obie granice są wyłączne |
| Wyślij | POST /messaging/threads/{id}/messages z polami text i requestId (UUID). Przy ponowieniu wyślij te same dane |
| Potwierdź odczyt | PUT /messaging/threads/{id}/read z polem seq |
| Subskrybuj | POST /messaging/threads/{id}/ticket zwraca jednorazowy ticket ważny 30 sekund |

Połącz się z WebSocketem /messaging/live na tym samym API, używając WSS przy HTTPS. W pierwszej ramce JSON wyślij pole ticket. Po ready pobierz historię lub zaległe wiadomości. Po każdym changed pobieraj wiadomości po ostatnim seq do strony krótszej niż 100. Kolejkuj odświeżenia, jeśli sygnał przyjdzie w trakcie pobierania. Po zamknięciu połączenia pobierz nowy bilet i powtórz procedurę z narastającym opóźnieniem. Połączenie odnawia autoryzację co pięć minut przez ponowne zestawienie. PostgreSQL LISTEN/NOTIFY wymaga jednego stałego połączenia sesyjnego na instancję API. Proxy musi przekazywać HTTP Upgrade.

## Weryfikacja

Po buildzie API uruchom node scripts/verify-message-sockets.cjs. Test transportu podstawia źródło powiadomień i dane autoryzacyjne. CHAT_MEMORY_STREAM=1 umożliwia przejście rzeczywistego protokołu WebSocket przez strumienie Node bez TCP.

Dla rzeczywistego API ustaw CHAT_API i CHAT_FIXTURES. Ten drugi parametr wskazuje lokalny plik JSON z tablicą rekordów zawierających customerToken, providerToken, orderId i visitId (tekst). Używaj wizyt testowych, ponieważ skrypty zapisują wiadomości. Nie dodawaj pliku z tokenami do repozytorium.

- node scripts/verify-messaging-api.cjs sprawdza widoczność, zapis, ponowienia i odczyt. Wymaga dwóch rekordów dla klientów spoza swoich organizacji.
- node scripts/load-messaging.cjs otwiera po jednym połączeniu na rekord, wysyła domyślnie 50 wiadomości na sekundę przez 30 sekund i sprawdza dostarczenie z odczytem przez HTTP. Parametry CHAT_RATE i CHAT_SECONDS sterują ruchem. Dla próby 1000 połączeń przygotuj 1000 odrębnych par klient–firma i wystarczającą liczbę testowych kont, by zachować rzeczywiste limity wysyłki i wydawania biletów. Wynik dotyczy wdrożenia wskazanego przez CHAT_API.
