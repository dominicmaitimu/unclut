<?php
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

$config = api_config();
api_require_local();
$database = api_database($config);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $statement = $database->prepare('SELECT id, name FROM boards WHERE user_id = ? ORDER BY updated_at DESC, created_at ASC');
    $statement->execute([$config['user_id']]);
    $boards = $statement->fetchAll();
    if (!$boards) {
        $id = '347e085a-304a-4055-ab8f-38f17d26754e';
        $statement = $database->prepare('INSERT INTO boards (id, user_id, name, created_at, updated_at) VALUES (?, ?, ?, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))');
        $statement->execute([$id, $config['user_id'], 'Mijn eerste bord']);
        $boards = [['id' => $id, 'name' => 'Mijn eerste bord']];
    }
    api_json(200, ['boards' => $boards]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: GET, POST');
    api_json(405, ['error' => 'Methode niet toegestaan.']);
}

api_require_local_origin();
$input = api_read_json();
$name = $input['name'] ?? null;
if (!is_string($name)) {
    api_json(400, ['error' => 'Een geldige bordnaam is verplicht.']);
}
$name = trim($name);
$nameLength = preg_match_all('/./us', $name);
if ($name === '' || $nameLength === false || $nameLength > 100) {
    api_json(400, ['error' => 'Een bordnaam van maximaal 100 tekens is verplicht.']);
}

$id = sprintf(
    '%08x-%04x-4%03x-%04x-%012x',
    random_int(0, 0xffffffff),
    random_int(0, 0xffff),
    random_int(0, 0x0fff),
    random_int(0, 0x3fff) | 0x8000,
    random_int(0, 0xffffffffffff)
);
$statement = $database->prepare('INSERT INTO boards (id, user_id, name, created_at, updated_at) VALUES (?, ?, ?, UTC_TIMESTAMP(6), UTC_TIMESTAMP(6))');
$statement->execute([$id, $config['user_id'], $name]);
api_json(201, ['board' => ['id' => $id, 'name' => $name]]);
