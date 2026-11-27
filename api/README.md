# UnClut lokaal met MySQL

Deze API is bedoeld voor lokaal gebruik. De PHP-server luistert alleen op `127.0.0.1`; stel deze API niet rechtstreeks bloot aan internet of je lokale netwerk.

1. Start je lokale MySQL-server en open phpMyAdmin.
2. Maak een lege database aan en importeer [`schema.sql`](./schema.sql). Het schema voegt jouw Supabase-ID (`847e085a-304a-4055-ab8f-38f17d26754e`) toe als lokale gebruiker, maakt het standaardbord `Mijn eerste bord` aan en koppelt gedachten met `user_id` aan dat account.
3. Kopieer `api/config.example.php` naar `api/config.php` (bijvoorbeeld met `cp api/config.example.php api/config.php`) en vul de MySQL-database, gebruiker en het wachtwoord in. Laat `user_id` op jouw ID staan. `config.php` wordt niet door Git bijgehouden.
4. Start vanuit de projectmap een terminal met `npm run dev:api`.
5. Start in een tweede terminal `npm run dev` en open `http://127.0.0.1:5173`.

De PHP-installatie moet de `pdo_mysql`-extensie bevatten. Pas in `config.php` de DSN aan als MySQL op een andere host of poort draait, bijvoorbeeld `mysql:host=127.0.0.1;port=8889;dbname=unclut;charset=utf8mb4`.

De API beperkt lezen, opslaan en verwijderen tot het ingestelde `user_id`. Borden en gedachten zijn aan die gebruiker gekoppeld; gedachten kunnen alleen worden verbonden met andere gedachten op hetzelfde actieve bord. Het schema heeft alvast een `users`-tabel en foreign key; de app gebruikt voorlopig alleen de ene geconfigureerde gebruiker. De gegevens staan in de lokale MySQL-database en worden niet automatisch naar een server gekopieerd. Maak regelmatig een export/backup via phpMyAdmin.

### Bestaande database bijwerken

Maak eerst een backup via phpMyAdmin. Importeer daarna [`migrations/001_boards.sql`](./migrations/001_boards.sql) eenmalig in de bestaande database. Deze migratie maakt het standaardbord aan en koppelt alle bestaande gedachten eraan. Importeer de volledige `schema.sql` niet over een bestaande database.
