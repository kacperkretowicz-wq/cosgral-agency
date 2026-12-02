# Wdrożenie cosgral.pl na SEOHOST

Workflow `Deploy cosgral.pl to SEOHOST` działa z domyślnej gałęzi repozytorium i domyślnie uruchamia próbę bez zapisu. Włączenie pola `publish` wdraża pliki z bieżącego wydania.

## Jednorazowe połączenie

1. W DirectAdmin dodaj osobne konto FTPS z katalogiem `/home/srv118385/domains/cosgral.pl/public_html`. To konto ma obsługiwać samą witrynę.
2. W ustawieniach GitHub utwórz środowisko `cosgral-production`. W ustawieniach gałęzi środowiska wybierz `Selected branches and tags` i dodaj gałąź `main`. W sekretach środowiska zapisz nazwę i hasło konta jako `COSGRAL_FTPS_USER` i `COSGRAL_FTPS_PASSWORD`. Jeżeli panel SEOHOST podaje port inny niż 21, dodaj zmienną `COSGRAL_FTPS_PORT`.
3. Uruchom próbę z wyłączonym polem `publish`. Po udanej próbie uruchom publikację z włączonym polem `publish`. Wynik weryfikacji HTTPS znajdziesz w logu Actions.

## Kolejne wydania

`cosgral-release.json` zawiera ścieżki względem `public_html` oraz sumy SHA-256 przed zmianą i po niej. Pliki wydania leżą pod tymi samymi ścieżkami w `.github/cosgral/release`. Dla nowego pliku `before` ma wartość `null`. W pierwszym wydaniu pozycje `refresh` aktualizują tylko podane wersje odwołań do skryptów w istniejących stronach, zachowując treść aktualnie opublikowaną na serwerze.

Przed przygotowaniem kolejnego wydania sprawdź wersje plików na produkcji i odśwież wykaz. Workflow zapisuje wyłącznie wymienione pliki. Każdy zapis weryfikuje po FTPS i następnie przez HTTPS. W razie błędu próbuje przywrócić pliki zmienione podczas danego uruchomienia.
