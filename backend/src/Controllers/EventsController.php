<?php
declare(strict_types=1);

namespace IcenvMeal\Controllers;

use DateTimeImmutable;
use DateTimeZone;
use IcenvMeal\Core\Audit;
use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class EventsController
{
    private const PUBLISH_ROLES = ['ADMIN', 'SECRETARIA', 'PRESBITERIO'];
    private const ALLOWED_CATEGORIES = ['proximos', 'conferencias', 'ministerios'];

    public function list(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $q = $request->getQueryParams();
        $from = (string)($q['from'] ?? '');
        $to = (string)($q['to'] ?? '');

        $where = [];
        $params = [];
        if ($from !== '') {
            $where[] = 'ends_at >= :from';
            $params[':from'] = $this->toUtcMysql($from);
        }
        if ($to !== '') {
            $where[] = 'starts_at <= :to';
            $params[':to'] = $this->toUtcMysql($to);
        }

        $sql = 'SELECT id, title, description_public, notes_internal, starts_at, ends_at, location_label, image_url, category, visibility, status, created_by, updated_by, updated_at
                FROM meal_events';
        if ($where) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY starts_at ASC LIMIT 300';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $events = array_map(static function (array $r): array {
            $r['id'] = (int)$r['id'];
            $r['created_by'] = (int)$r['created_by'];
            $r['updated_by'] = (int)$r['updated_by'];
            $r['starts_at'] = gmdate('c', strtotime((string)$r['starts_at'] . ' UTC'));
            $r['ends_at'] = gmdate('c', strtotime((string)$r['ends_at'] . ' UTC'));
            return $r;
        }, $rows);

        return ResponseHelper::json($response, ['events' => $events], 200);
    }

    public function create(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        $body = ResponseHelper::readJsonBody((string)$request->getBody());

        $title = trim((string)($body['title'] ?? ''));
        $startsRaw = (string)($body['starts_at'] ?? '');
        $endsRaw = (string)($body['ends_at'] ?? '');
        $visibility = strtoupper(trim((string)($body['visibility'] ?? 'MEAL_INTERNAL')));

        if ($title === '' || $startsRaw === '' || $endsRaw === '') {
            return ResponseHelper::error($response, 'Título, início e término são obrigatórios.', 422);
        }
        if (!in_array($visibility, ['MEAL_INTERNAL', 'PUBLIC'], true)) {
            return ResponseHelper::error($response, 'Visibilidade inválida.', 422);
        }
        if ($visibility === 'PUBLIC' && !Auth::hasRole($session, self::PUBLISH_ROLES)) {
            return ResponseHelper::error($response, 'Apenas Secretaria ou Presbitério podem publicar eventos no site oficial.', 403);
        }

        $startsUtc = $this->toUtcMysql($startsRaw);
        $endsUtc = $this->toUtcMysql($endsRaw);
        if ($endsUtc <= $startsUtc) {
            return ResponseHelper::error($response, 'O horário de término deve ser posterior ao início.', 422);
        }

        $category = strtolower(trim((string)($body['category'] ?? 'proximos')));
        if (!in_array($category, self::ALLOWED_CATEGORIES, true)) {
            $category = 'proximos';
        }
        $imageUrl = isset($body['image_url']) && trim((string)$body['image_url']) !== ''
            ? trim((string)$body['image_url'])
            : null;

        $stmt = $pdo->prepare(
            "INSERT INTO meal_events (title, description_public, notes_internal, starts_at, ends_at, location_label, image_url, category, visibility, status, created_by, updated_by)
             VALUES (:title, :desc_pub, :notes_int, :starts, :ends, :loc, :img, :cat, :vis, 'AGENDADO', :uid, :uid2)"
        );
        $stmt->execute([
            ':title' => $title,
            ':desc_pub' => isset($body['description_public']) ? trim((string)$body['description_public']) : null,
            ':notes_int' => isset($body['notes_internal']) ? trim((string)$body['notes_internal']) : null,
            ':starts' => $startsUtc,
            ':ends' => $endsUtc,
            ':loc' => isset($body['location_label']) ? trim((string)$body['location_label']) : null,
            ':img' => $imageUrl,
            ':cat' => $category,
            ':vis' => $visibility,
            ':uid' => (int)$session['id'],
            ':uid2' => (int)$session['id'],
        ]);
        $id = (int)$pdo->lastInsertId();
        Audit::log($pdo, 'EVENT', $id, 'CREATED', (int)$session['id'], ['visibility' => $visibility]);

        $warning = $this->checkRegularServiceOverlap($startsUtc, $endsUtc);
        return ResponseHelper::json($response, ['id' => $id, 'warning' => $warning], 201);
    }

    public function update(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        $id = (int)($args['id'] ?? 0);

        $stmt = $pdo->prepare('SELECT * FROM meal_events WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            return ResponseHelper::error($response, 'Evento não encontrado.', 404);
        }

        $isAdmin = Auth::hasRole($session, self::PUBLISH_ROLES);
        $isOwner = (int)$existing['created_by'] === (int)$session['id'];
        if (!$isAdmin && (!$isOwner || (string)$existing['visibility'] === 'PUBLIC')) {
            return ResponseHelper::error($response, 'Sem permissão para alterar este evento.', 403);
        }

        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $visibility = isset($body['visibility']) ? strtoupper(trim((string)$body['visibility'])) : (string)$existing['visibility'];
        if ($visibility === 'PUBLIC' && !$isAdmin) {
            return ResponseHelper::error($response, 'Apenas Secretaria ou Presbitério podem publicar eventos no site oficial.', 403);
        }

        $status = isset($body['status']) ? strtoupper(trim((string)$body['status'])) : (string)$existing['status'];
        if (!in_array($status, ['AGENDADO', 'CANCELADO'], true)) {
            return ResponseHelper::error($response, 'Status inválido.', 422);
        }

        $startsUtc = isset($body['starts_at']) ? $this->toUtcMysql((string)$body['starts_at']) : (string)$existing['starts_at'];
        $endsUtc = isset($body['ends_at']) ? $this->toUtcMysql((string)$body['ends_at']) : (string)$existing['ends_at'];
        if ($endsUtc <= $startsUtc) {
            return ResponseHelper::error($response, 'O horário de término deve ser posterior ao início.', 422);
        }

        $category = isset($body['category']) ? strtolower(trim((string)$body['category'])) : (string)($existing['category'] ?? 'proximos');
        if (!in_array($category, self::ALLOWED_CATEGORIES, true)) {
            $category = 'proximos';
        }
        $imageUrl = array_key_exists('image_url', $body)
            ? (trim((string)$body['image_url']) !== '' ? trim((string)$body['image_url']) : null)
            : ($existing['image_url'] ?? null);

        $upd = $pdo->prepare(
            'UPDATE meal_events
             SET title = :title, description_public = :desc_pub, notes_internal = :notes_int,
                 starts_at = :starts, ends_at = :ends, location_label = :loc,
                 image_url = :img, category = :cat,
                 visibility = :vis, status = :status, updated_by = :uid
             WHERE id = :id'
        );
        $upd->execute([
            ':title' => isset($body['title']) ? trim((string)$body['title']) : (string)$existing['title'],
            ':desc_pub' => array_key_exists('description_public', $body) ? ($body['description_public'] ?: null) : $existing['description_public'],
            ':notes_int' => array_key_exists('notes_internal', $body) ? ($body['notes_internal'] ?: null) : $existing['notes_internal'],
            ':starts' => $startsUtc,
            ':ends' => $endsUtc,
            ':loc' => array_key_exists('location_label', $body) ? ($body['location_label'] ?: null) : $existing['location_label'],
            ':img' => $imageUrl,
            ':cat' => $category,
            ':vis' => $visibility,
            ':status' => $status,
            ':uid' => (int)$session['id'],
            ':id' => $id,
        ]);

        Audit::log($pdo, 'EVENT', $id, 'UPDATED', (int)$session['id'], ['visibility' => $visibility, 'status' => $status]);
        $warning = $this->checkRegularServiceOverlap($startsUtc, $endsUtc);
        return ResponseHelper::json($response, ['ok' => true, 'warning' => $warning], 200);
    }

    public function cancel(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        $id = (int)($args['id'] ?? 0);

        $stmt = $pdo->prepare('SELECT created_by, visibility FROM meal_events WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            return ResponseHelper::error($response, 'Evento não encontrado.', 404);
        }

        $isAdmin = Auth::hasRole($session, self::PUBLISH_ROLES);
        $isOwner = (int)$existing['created_by'] === (int)$session['id'];
        if (!$isAdmin && (!$isOwner || (string)$existing['visibility'] === 'PUBLIC')) {
            return ResponseHelper::error($response, 'Sem permissão para cancelar este evento.', 403);
        }

        $upd = $pdo->prepare("UPDATE meal_events SET status = 'CANCELADO', updated_by = :uid WHERE id = :id");
        $upd->execute([':uid' => (int)$session['id'], ':id' => $id]);
        Audit::log($pdo, 'EVENT', $id, 'CANCELLED', (int)$session['id']);

        return ResponseHelper::json($response, ['ok' => true], 200);
    }

    private function toUtcMysql(string $input): string
    {
        $dt = new DateTimeImmutable($input);
        return $dt->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    }

    private function checkRegularServiceOverlap(string $startsUtc, string $endsUtc): ?string
    {
        $sp = new DateTimeZone('America/Sao_Paulo');
        $start = (new DateTimeImmutable($startsUtc, new DateTimeZone('UTC')))->setTimezone($sp);
        $end = (new DateTimeImmutable($endsUtc, new DateTimeZone('UTC')))->setTimezone($sp);

        $day = (int)$start->format('w'); // 0 = Domingo, 2 = Terça
        $sMin = ((int)$start->format('H')) * 60 + (int)$start->format('i');
        $eMin = ((int)$end->format('H')) * 60 + (int)$end->format('i');

        $regular = [
            0 => [
                ['label' => 'EBD (Domingo 09:30)', 'start' => 570, 'end' => 660],
                ['label' => 'Culto Solene (Domingo 18:00)', 'start' => 1080, 'end' => 1200],
            ],
            2 => [
                ['label' => 'Oração e Estudo (Terça 20:00)', 'start' => 1200, 'end' => 1320],
            ],
        ];

        foreach ($regular[$day] ?? [] as $svc) {
            if ($sMin < $svc['end'] && $eMin > $svc['start']) {
                return 'Atenção: este horário sobrepõe o culto regular — ' . $svc['label'] . '.';
            }
        }
        return null;
    }
}
