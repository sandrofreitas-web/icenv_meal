<?php
declare(strict_types=1);

namespace IcenvMeal\Controllers;

use DateTimeImmutable;
use DateTimeZone;
use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class DashboardController
{
    private const RESTRICTED_ROLES = ['ADMIN', 'SECRETARIA', 'PRESBITERIO'];
    private const KB_MANAGER_ROLES = ['ADMIN', 'SECRETARIA'];

    public function summary(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $userId = (int)$session['id'];
        $canSeeRestricted = Auth::hasRole($session, self::RESTRICTED_ROLES);
        $isKbManager = Auth::hasRole($session, self::KB_MANAGER_ROLES);
        $todaySp = (new DateTimeImmutable('now', new DateTimeZone('America/Sao_Paulo')))->format('Y-m-d');

        // Encaminhamentos em aberto / em andamento
        $actionScopeSql = $canSeeRestricted ? '' : " AND (m.id IS NULL OR m.access_scope = 'MEAL_ALL')";

        $stmtActionCounts = $pdo->prepare(
            "SELECT
                COUNT(*) AS total_open_count,
                SUM(CASE WHEN a.owner_user_id = :uid THEN 1 ELSE 0 END) AS my_open_count,
                SUM(CASE WHEN a.due_date IS NOT NULL AND a.due_date < :today THEN 1 ELSE 0 END) AS overdue_count
             FROM meal_action_items a
             LEFT JOIN meal_minutes m ON m.id = a.minute_id
             WHERE a.status IN ('ABERTA', 'EM_ANDAMENTO'){$actionScopeSql}"
        );
        $stmtActionCounts->execute([
            ':uid' => $userId,
            ':today' => $todaySp,
        ]);
        $actionCounts = $stmtActionCounts->fetch() ?: [];

        $stmtOpenItems = $pdo->prepare(
            "SELECT a.id, a.minute_id, a.event_id, a.title, a.owner_user_id,
                    COALESCE(u.name, a.owner_label) AS owner_display,
                    a.owner_label, a.due_date, a.status
             FROM meal_action_items a
             LEFT JOIN meal_users u ON u.id = a.owner_user_id
             LEFT JOIN meal_minutes m ON m.id = a.minute_id
             WHERE a.status IN ('ABERTA', 'EM_ANDAMENTO'){$actionScopeSql}
             ORDER BY (a.owner_user_id = :uid) DESC, a.due_date IS NULL ASC, a.due_date ASC, a.id DESC
             LIMIT 20"
        );
        $stmtOpenItems->execute([':uid' => $userId]);
        $openItems = array_map(static function (array $r): array {
            return [
                'id' => (int)$r['id'],
                'minute_id' => $r['minute_id'] !== null ? (int)$r['minute_id'] : null,
                'event_id' => $r['event_id'] !== null ? (int)$r['event_id'] : null,
                'title' => (string)$r['title'],
                'owner_user_id' => $r['owner_user_id'] !== null ? (int)$r['owner_user_id'] : null,
                'owner_display' => $r['owner_display'] !== null ? (string)$r['owner_display'] : null,
                'owner_label' => $r['owner_label'] !== null ? (string)$r['owner_label'] : null,
                'due_date' => $r['due_date'] !== null ? (string)$r['due_date'] : null,
                'status' => (string)$r['status'],
            ];
        }, $stmtOpenItems->fetchAll());

        // Eventos futuros agendados
        $upcomingCount = (int)$pdo->query(
            "SELECT COUNT(*) FROM meal_events WHERE status = 'AGENDADO' AND ends_at >= UTC_TIMESTAMP()"
        )->fetchColumn();

        $eventRows = $pdo->query(
            "SELECT id, title, description_public, notes_internal, starts_at, ends_at,
                    location_label, image_url, category, visibility, status, created_by
             FROM meal_events
             WHERE status = 'AGENDADO' AND ends_at >= UTC_TIMESTAMP()
             ORDER BY starts_at ASC
             LIMIT 5"
        )->fetchAll();

        $upcomingEvents = array_map(static function (array $r): array {
            $r['id'] = (int)$r['id'];
            $r['created_by'] = (int)$r['created_by'];
            $r['starts_at'] = gmdate('c', strtotime((string)$r['starts_at'] . ' UTC'));
            $r['ends_at'] = gmdate('c', strtotime((string)$r['ends_at'] . ' UTC'));
            return $r;
        }, $eventRows);

        // Documentos institucionais recentes
        $minuteWhere = $canSeeRestricted ? '' : " WHERE access_scope = 'MEAL_ALL'";
        $minuteCounts = $pdo->query(
            "SELECT
                COUNT(*) AS total_count,
                SUM(CASE WHEN status = 'RASCUNHO' THEN 1 ELSE 0 END) AS draft_count
             FROM meal_minutes{$minuteWhere}"
        )->fetch() ?: [];

        $minuteRows = $pdo->query(
            "SELECT id, meeting_type, access_scope, meeting_date, title, status,
                    rtd_protocol, rtd_registered_at, rtd_document_id, version
             FROM meal_minutes{$minuteWhere}
             ORDER BY meeting_date DESC, id DESC
             LIMIT 4"
        )->fetchAll();

        $recentMinutes = array_map(static function (array $r): array {
            $r['id'] = (int)$r['id'];
            $r['rtd_document_id'] = $r['rtd_document_id'] !== null ? (int)$r['rtd_document_id'] : null;
            $r['version'] = (int)$r['version'];
            return $r;
        }, $minuteRows);

        // Resumo do acervo institucional
        $kbWhereParts = [];
        if (!$isKbManager) {
            $kbWhereParts[] = 'is_published = 1';
        }
        if (!$canSeeRestricted) {
            $kbWhereParts[] = "access_scope = 'MEAL_ALL'";
        }
        $kbWhere = $kbWhereParts !== [] ? ' WHERE ' . implode(' AND ', $kbWhereParts) : '';
        $kbCounts = $pdo->query(
            "SELECT
                COUNT(*) AS total_articles,
                COUNT(DISTINCT CASE WHEN folder_path <> '' THEN folder_path END) AS folders_count
             FROM meal_kb_articles{$kbWhere}"
        )->fetch() ?: [];

        // Resumo administrativo (Site Publico + Lideranca)
        $admin = null;
        if ($canSeeRestricted) {
            $admin = [
                'unread_messages_count' => (int)$pdo->query(
                    "SELECT COUNT(*) FROM site_messages WHERE status = 'unread'"
                )->fetchColumn(),
                'sermons_count' => (int)$pdo->query(
                    'SELECT COUNT(*) FROM site_sermons'
                )->fetchColumn(),
                'active_slides_count' => (int)$pdo->query(
                    'SELECT COUNT(*) FROM site_carousel_slides WHERE active = 1'
                )->fetchColumn(),
                'public_upcoming_events_count' => (int)$pdo->query(
                    "SELECT COUNT(*) FROM meal_events WHERE status = 'AGENDADO' AND visibility = 'PUBLIC' AND ends_at >= UTC_TIMESTAMP()"
                )->fetchColumn(),
                'active_leaders_count' => (int)$pdo->query(
                    'SELECT COUNT(*) FROM meal_users WHERE active = 1'
                )->fetchColumn(),
            ];
        }

        return ResponseHelper::json($response, [
            'today_sp' => $todaySp,
            'action_items' => [
                'total_open_count' => (int)($actionCounts['total_open_count'] ?? 0),
                'my_open_count' => (int)($actionCounts['my_open_count'] ?? 0),
                'overdue_count' => (int)($actionCounts['overdue_count'] ?? 0),
                'open_items' => $openItems,
            ],
            'events' => [
                'upcoming_count' => $upcomingCount,
                'upcoming' => $upcomingEvents,
            ],
            'minutes' => [
                'total_count' => (int)($minuteCounts['total_count'] ?? 0),
                'draft_count' => (int)($minuteCounts['draft_count'] ?? 0),
                'recent' => $recentMinutes,
            ],
            'kb' => [
                'total_articles' => (int)($kbCounts['total_articles'] ?? 0),
                'folders_count' => (int)($kbCounts['folders_count'] ?? 0),
            ],
            'admin' => $admin,
        ], 200);
    }
}
