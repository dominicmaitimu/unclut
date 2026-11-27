<?php
declare(strict_types=1);

function api_json(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function api_config(): array
{
    $path = __DIR__ . '/config.php';
    if (!is_file($path)) {
        api_json(503, ['error' => 'De API is nog niet ingesteld. Maak api/config.php aan met je lokale databasegegevens.']);
    }

    $config = require $path;
    foreach (['db_dsn', 'db_user', 'db_password', 'user_id'] as $key) {
        if (!array_key_exists($key, $config) || strpos((string) $config[$key], 'YOUR_') !== false) {
            api_json(503, ['error' => 'De API-configuratie is niet volledig ingevuld.']);
        }
    }
    if (!is_string($config['user_id']) || !preg_match('/^[a-f0-9-]{36}$/i', $config['user_id'])) {
        api_json(503, ['error' => 'De API-configuratie bevat geen geldig gebruikers-ID.']);
    }
    return $config;
}

function api_require_local(): void
{
    $remoteAddress = $_SERVER['REMOTE_ADDR'] ?? '';
    if ($remoteAddress !== '127.0.0.1' && $remoteAddress !== '::1') {
        api_json(403, ['error' => 'Deze lokale API accepteert alleen verbindingen vanaf deze computer.']);
    }
}

function api_require_local_origin(): void
{
    $origin = parse_url($_SERVER['HTTP_ORIGIN'] ?? '');
    if (!is_array($origin)) {
        api_json(403, ['error' => 'Ongeldig lokaal verzoek. Open UnClut via http://127.0.0.1:5173.']);
    }
    $host = $origin['host'] ?? '';
    $port = $origin['port'] ?? null;
    if (($origin['scheme'] ?? '') !== 'http' || !in_array($host, ['127.0.0.1', 'localhost'], true) || $port !== 5173) {
        api_json(403, ['error' => 'Ongeldig lokaal verzoek. Open UnClut via http://127.0.0.1:5173.']);
    }
}

function api_read_json(): array
{
    $body = file_get_contents('php://input');
    try {
        $data = json_decode($body ?: '', true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $error) {
        api_json(400, ['error' => 'Ongeldige JSON-inhoud.']);
    }
    if (!is_array($data)) {
        api_json(400, ['error' => 'Ongeldige aanvraag.']);
    }
    return $data;
}

function api_database(array $config): PDO
{
    try {
        return new PDO($config['db_dsn'], $config['db_user'], $config['db_password'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (PDOException $error) {
        error_log('UnClut database connection failed: ' . $error->getMessage());
        api_json(500, ['error' => 'Kan geen verbinding maken met de database. Controleer de serverconfiguratie.']);
    }
}

function api_id($value): string
{
    if (!is_string($value) || !preg_match('/^[a-f0-9-]{36}$/i', $value)) {
        api_json(400, ['error' => 'Ongeldig gedachten-ID.']);
    }
    return $value;
}

function api_timestamp($value): string
{
    if (!is_string($value) || $value === '') {
        api_json(400, ['error' => 'Een geldige datum ontbreekt.']);
    }
    try {
        return (new DateTimeImmutable($value))->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.u');
    } catch (Exception $error) {
        api_json(400, ['error' => 'Ongeldige datum.']);
    }
}

function api_format_row(array $row): array
{
    foreach (['actions', 'links', 'notes', 'map_position'] as $field) {
        $row[$field] = $row[$field] === null ? null : json_decode($row[$field], true);
    }
    $row['archived'] = (bool) $row['archived'];
    $row['weight'] = (int) $row['weight'];
    return $row;
}
