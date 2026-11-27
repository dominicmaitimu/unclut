<?php
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

$config = api_config();
api_require_local();

$database = api_database($config);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (isset($_GET['id'])) {
        $statement = $database->prepare('SELECT *, DATE_FORMAT(created_at, "%Y-%m-%dT%H:%i:%s.%fZ") AS created_at_iso, DATE_FORMAT(updated_at, "%Y-%m-%dT%H:%i:%s.%fZ") AS updated_at_iso FROM mind_clutters WHERE id = ? AND user_id = ?');
        $statement->execute([api_id($_GET['id']), $config['user_id']]);
        $row = $statement->fetch();
        if ($row) {
            $row['created_at'] = $row['created_at_iso'];
            $row['updated_at'] = $row['updated_at_iso'];
            unset($row['created_at_iso'], $row['updated_at_iso']);
            $row = api_format_row($row);
        }
        api_json(200, ['mindClutter' => $row]);
    }

    $where = isset($_GET['includeArchived']) && $_GET['includeArchived'] === '0' ? ' AND archived = 0' : '';
    $parameters = [$config['user_id']];
    if (isset($_GET['boardId'])) {
        $where .= ' AND board_id = ?';
        $parameters[] = api_id($_GET['boardId']);
    }
    $statement = $database->prepare('SELECT *, DATE_FORMAT(created_at, "%Y-%m-%dT%H:%i:%s.%fZ") AS created_at_iso, DATE_FORMAT(updated_at, "%Y-%m-%dT%H:%i:%s.%fZ") AS updated_at_iso FROM mind_clutters WHERE user_id = ?' . $where . ' ORDER BY updated_at DESC');
    $statement->execute($parameters);
    $rows = array_map(static function (array $row): array {
        $row['created_at'] = $row['created_at_iso'];
        $row['updated_at'] = $row['updated_at_iso'];
        unset($row['created_at_iso'], $row['updated_at_iso']);
        return api_format_row($row);
    }, $statement->fetchAll());
    api_json(200, ['mindClutters' => $rows]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: GET, POST');
    api_json(405, ['error' => 'Methode niet toegestaan.']);
}

api_require_local_origin();
$input = api_read_json();

if (($input['action'] ?? '') === 'delete') {
    $statement = $database->prepare('DELETE FROM mind_clutters WHERE id = ? AND user_id = ?');
    $statement->execute([api_id($input['id'] ?? null), $config['user_id']]);
    api_json(200, ['deleted' => true]);
}

if (($input['action'] ?? '') !== 'save' || !is_array($input['mindClutter'] ?? null)) {
    api_json(400, ['error' => 'Ongeldige opslagaanvraag.']);
}

$mindClutter = $input['mindClutter'];
$id = api_id($mindClutter['id'] ?? null);
$title = $mindClutter['title'] ?? null;
$content = $mindClutter['content'] ?? null;
$originalContent = $mindClutter['original_content'] ?? null;
$weight = filter_var($mindClutter['weight'] ?? null, FILTER_VALIDATE_INT);
if (!is_string($title) || $title === '' || !is_string($content) || !is_string($originalContent) || $weight === false || $weight < 1 || $weight > 5) {
    api_json(400, ['error' => 'Ongeldige gedachtegegevens.']);
}

$status = $mindClutter['status'] ?? 'thought';
$statusBeforeArchive = $mindClutter['status_before_archive'] ?? null;
$categoryId = $mindClutter['category_id'] ?? null;
$boardId = api_id($mindClutter['board_id'] ?? null);
$archived = filter_var($mindClutter['archived'] ?? false, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
if (!is_string($status) || ($statusBeforeArchive !== null && !is_string($statusBeforeArchive)) || ($categoryId !== null && !is_string($categoryId)) || $archived === null) {
    api_json(400, ['error' => 'Ongeldige gedachtegegevens.']);
}
$boardStatement = $database->prepare('SELECT 1 FROM boards WHERE id = ? AND user_id = ?');
$boardStatement->execute([$boardId, $config['user_id']]);
if (!$boardStatement->fetchColumn()) {
    api_json(400, ['error' => 'Het geselecteerde bord bestaat niet.']);
}

$jsonFields = [];
foreach (['actions', 'links', 'notes', 'map_position'] as $field) {
    $value = $mindClutter[$field] ?? null;
    if ($field !== 'map_position' && !is_array($value)) {
        api_json(400, ['error' => 'Ongeldige gedachtegegevens.']);
    }
    if ($field === 'map_position' && $value !== null && !is_array($value)) {
        api_json(400, ['error' => 'Ongeldige gedachtegegevens.']);
    }
    $jsonFields[$field] = $value === null ? null : json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
}

$createdAt = api_timestamp($mindClutter['created_at'] ?? null);
$updatedAt = api_timestamp($mindClutter['updated_at'] ?? null);
$statement = $database->prepare(
    'INSERT INTO mind_clutters
      (id, user_id, board_id, title, content, original_content, created_at, updated_at, weight, status, status_before_archive, category_id, archived, actions, links, notes, map_position)
     VALUES
      (:id, :user_id, :board_id, :title, :content, :original_content, :created_at, :updated_at, :weight, :status, :status_before_archive, :category_id, :archived, :actions, :links, :notes, :map_position)
     ON DUPLICATE KEY UPDATE
      board_id = VALUES(board_id), title = VALUES(title), content = VALUES(content), original_content = VALUES(original_content),
      created_at = VALUES(created_at), updated_at = VALUES(updated_at), weight = VALUES(weight), status = VALUES(status),
      status_before_archive = VALUES(status_before_archive), category_id = VALUES(category_id), archived = VALUES(archived),
      actions = VALUES(actions), links = VALUES(links), notes = VALUES(notes), map_position = VALUES(map_position)'
);
$statement->execute([
    'id' => $id,
    'user_id' => $config['user_id'],
    'board_id' => $boardId,
    'title' => $title,
    'content' => $content,
    'original_content' => $originalContent,
    'created_at' => $createdAt,
    'updated_at' => $updatedAt,
    'weight' => $weight,
    'status' => $status,
    'status_before_archive' => $statusBeforeArchive,
    'category_id' => $categoryId,
    'archived' => $archived ? 1 : 0,
    'actions' => $jsonFields['actions'],
    'links' => $jsonFields['links'],
    'notes' => $jsonFields['notes'],
    'map_position' => $jsonFields['map_position'],
]);

$rowStatement = $database->prepare('SELECT *, DATE_FORMAT(created_at, "%Y-%m-%dT%H:%i:%s.%fZ") AS created_at_iso, DATE_FORMAT(updated_at, "%Y-%m-%dT%H:%i:%s.%fZ") AS updated_at_iso FROM mind_clutters WHERE id = ? AND user_id = ?');
$rowStatement->execute([$id, $config['user_id']]);
$row = $rowStatement->fetch();
$row['created_at'] = $row['created_at_iso'];
$row['updated_at'] = $row['updated_at_iso'];
unset($row['created_at_iso'], $row['updated_at_iso']);
api_json(200, ['mindClutter' => api_format_row($row)]);
