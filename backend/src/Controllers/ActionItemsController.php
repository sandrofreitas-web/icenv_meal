<?php
declare(strict_types=1);

namespace IcenvMeal\Controllers;

use IcenvMeal\Core\Audit;
use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class ActionItemsController
{
    public function list(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $q = $request->getQueryParams();
        $where = [];
        $params = [];

        if (($q['mine'] ?? '') === '1') {
            $where[] = 'a.owner_user_id = :uid';
            $params[':uid'] = (int)$session['id'];
        }
        if (!empty($q['status'])) {
            $where[] = 'a.status = :status';
            $params[':status'] = strtoupper((string)$q['status']);
        }
        if (!Auth::hasRole($session, ['ADMIN', 'PRESBITERIO', 'SECRETARIA'])) {
            $where[] = "(m.id IS NULL OR m.access_scope = 'MEAL_ALL')";
        }

        $sql = 'SELECT a.id, a.minute_id, a.event_id, a.title, a.owner_user_id,
                       COALESCE(u.name, a.owner_label) AS owner_display,
                       a.owner_label, a.due_date, a.status, a.updated_at
                FROM meal_action_items a
                LEFT JOIN meal_users u ON u.id = a.owner_user_id
                LEFT JOIN meal_minutes m ON m.id = a.minute_id';
        if ($where) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY a.due_date IS NULL, a.due_date ASC, a.id DESC LIMIT 300';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return ResponseHelper::json($response, ['action_items' => $stmt->fetchAll()], 200);
    }

    public function create(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        $body = ResponseHelper::readJsonBody((string)$request->getBody());

        $title = trim((string)($body['title'] ?? ''));
        if ($title === '') {
            return ResponseHelper::error($response, 'Descrição da pendência é obrigatória.', 422);
        }

        $ownerUserId = isset($body['owner_user_id']) && $body['owner_user_id'] ? (int)$body['owner_user_id'] : null;
        $ownerLabel = $ownerUserId === null ? (trim((string)($body['owner_label'] ?? '')) ?: null) : null;

        $stmt = $pdo->prepare(
            "INSERT INTO meal_action_items (minute_id, event_id, title, owner_user_id, owner_label, due_date, status, created_by, updated_by)
             VALUES (:mid, :eid, :title, :ouid, :olabel, :due, 'ABERTA', :uid, :uid2)"
        );
        $stmt->execute([
            ':mid' => isset($body['minute_id']) && $body['minute_id'] ? (int)$body['minute_id'] : null,
            ':eid' => isset($body['event_id']) && $body['event_id'] ? (int)$body['event_id'] : null,
            ':title' => $title,
            ':ouid' => $ownerUserId,
            ':olabel' => $ownerLabel,
            ':due' => !empty($body['due_date']) ? trim((string)$body['due_date']) : null,
            ':uid' => (int)$session['id'],
            ':uid2' => (int)$session['id'],
        ]);
        $id = (int)$pdo->lastInsertId();
        Audit::log($pdo, 'ACTION_ITEM', $id, 'CREATED', (int)$session['id']);

        return ResponseHelper::json($response, ['id' => $id], 201);
    }

    public function bulkCreate(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }
        if (!Auth::hasRole($session, ['ADMIN', 'SECRETARIA', 'PRESBITERIO'])) {
            return ResponseHelper::error($response, 'Apenas Administrador, Secretaria ou Presbitério podem importar itens em lote.', 403);
        }

        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $items = $body['items'] ?? null;
        if (!is_array($items) || $items === []) {
            return ResponseHelper::error($response, 'Informe ao menos um item para importar.', 422);
        }
        if (count($items) > 50) {
            return ResponseHelper::error($response, 'Limite máximo de 50 itens por importação.', 422);
        }

        $uid = (int)$session['id'];
        $sourceSha256 = isset($body['source_sha256']) ? substr(trim((string)$body['source_sha256']), 0, 64) : null;
        $sourceName = isset($body['source_name']) ? substr(trim((string)$body['source_name']), 0, 120) : null;

        $insert = $pdo->prepare(
            "INSERT INTO meal_action_items (minute_id, event_id, title, owner_user_id, owner_label, due_date, status, created_by, updated_by)
             VALUES (NULL, NULL, :title, :ouid, :olabel, :due, :status, :uid, :uid2)"
        );

        $createdIds = [];
        $pdo->beginTransaction();
        try {
            foreach ($items as $raw) {
                if (!is_array($raw)) {
                    continue;
                }
                $title = substr(trim((string)($raw['title'] ?? '')), 0, 255);
                if ($title === '') {
                    continue;
                }
                $ownerUserId = isset($raw['owner_user_id']) && $raw['owner_user_id'] ? (int)$raw['owner_user_id'] : null;
                $ownerLabel = $ownerUserId === null ? (trim((string)($raw['owner_label'] ?? '')) ?: null) : null;
                $dueDate = !empty($raw['due_date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', trim((string)$raw['due_date']))
                    ? trim((string)$raw['due_date'])
                    : null;
                $status = strtoupper(trim((string)($raw['status'] ?? 'ABERTA')));
                if (!in_array($status, ['ABERTA', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA'], true)) {
                    $status = 'ABERTA';
                }

                $insert->execute([
                    ':title' => $title,
                    ':ouid' => $ownerUserId,
                    ':olabel' => $ownerLabel,
                    ':due' => $dueDate,
                    ':status' => $status,
                    ':uid' => $uid,
                    ':uid2' => $uid,
                ]);
                $createdIds[] = (int)$pdo->lastInsertId();
            }

            if ($createdIds === []) {
                $pdo->rollBack();
                return ResponseHelper::error($response, 'Nenhum item válido foi informado.', 422);
            }

            Audit::log($pdo, 'ACTION_ITEM_BULK', 0, 'IMPORTED', $uid, [
                'count' => count($createdIds),
                'source_sha256' => $sourceSha256,
                'source_name' => $sourceName,
            ]);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            return ResponseHelper::error($response, 'Falha ao gravar itens importados.', 500);
        }

        return ResponseHelper::json($response, [
            'ok' => true,
            'created_count' => count($createdIds),
            'ids' => $createdIds,
        ], 201);
    }

    public function update(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        $id = (int)($args['id'] ?? 0);

        $stmt = $pdo->prepare('SELECT * FROM meal_action_items WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            return ResponseHelper::error($response, 'Pendência não encontrada.', 404);
        }

        $isAdmin = Auth::hasRole($session, ['ADMIN', 'SECRETARIA', 'PRESBITERIO']);
        $isOwner = $existing['owner_user_id'] !== null && (int)$existing['owner_user_id'] === (int)$session['id'];
        if (!$isAdmin && !$isOwner) {
            return ResponseHelper::error($response, 'Apenas o responsável, Secretaria ou Presbitério podem alterar esta pendência.', 403);
        }

        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $status = isset($body['status']) ? strtoupper(trim((string)$body['status'])) : (string)$existing['status'];
        if (!in_array($status, ['ABERTA', 'EM_ANDAMENTO', 'CONCLUIDA', 'CANCELADA'], true)) {
            return ResponseHelper::error($response, 'Status inválido.', 422);
        }

        $ownerUserId = array_key_exists('owner_user_id', $body)
            ? ($body['owner_user_id'] ? (int)$body['owner_user_id'] : null)
            : $existing['owner_user_id'];
        $ownerLabel = $ownerUserId !== null
            ? null
            : (array_key_exists('owner_label', $body) ? ($body['owner_label'] ?: null) : $existing['owner_label']);

        $upd = $pdo->prepare(
            'UPDATE meal_action_items
             SET title = :title, owner_user_id = :ouid, owner_label = :olabel, due_date = :due, status = :status, updated_by = :uid
             WHERE id = :id'
        );
        $upd->execute([
            ':title' => isset($body['title']) ? trim((string)$body['title']) : (string)$existing['title'],
            ':ouid' => $ownerUserId,
            ':olabel' => $ownerLabel,
            ':due' => array_key_exists('due_date', $body) ? ($body['due_date'] ?: null) : $existing['due_date'],
            ':status' => $status,
            ':uid' => (int)$session['id'],
            ':id' => $id,
        ]);

        Audit::log($pdo, 'ACTION_ITEM', $id, 'UPDATED', (int)$session['id'], ['status' => $status]);
        return ResponseHelper::json($response, ['ok' => true], 200);
    }
}
