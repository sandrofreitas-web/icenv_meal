<?php
declare(strict_types=1);

namespace IcenvMeal\Controllers;

use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Throwable;

final class PublicController
{
    public function health(Request $request, Response $response): Response
    {
        try {
            $pdo = Database::get();
            $pdo->query('SELECT 1');
            $storage = $_ENV['PRIVATE_STORAGE_PATH'] ?? '';
            if ($storage === '' || !is_dir($storage) || !is_writable($storage)) {
                return ResponseHelper::json($response, ['status' => 'degraded'], 503);
            }
            return ResponseHelper::json($response, ['status' => 'ok'], 200);
        } catch (Throwable) {
            return ResponseHelper::json($response, ['status' => 'error'], 503);
        }
    }

    public function publicEvents(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $stmt = $pdo->query(
            "SELECT id, title, description_public, starts_at, ends_at, location_label
             FROM meal_events
             WHERE visibility = 'PUBLIC'
               AND status = 'AGENDADO'
               AND ends_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)
             ORDER BY starts_at ASC
             LIMIT 100"
        );
        $rows = $stmt->fetchAll();

        $events = array_map(static fn(array $r): array => [
            'id' => (int)$r['id'],
            'title' => (string)$r['title'],
            'description_public' => $r['description_public'],
            'starts_at' => gmdate('c', strtotime((string)$r['starts_at'] . ' UTC')),
            'ends_at' => gmdate('c', strtotime((string)$r['ends_at'] . ' UTC')),
            'location_label' => $r['location_label'] ?? 'Igreja Cristã Evangélica Nova Vida',
        ], $rows);

        return ResponseHelper::json($response, ['events' => $events], 200)
            ->withHeader('Cache-Control', 'public, max-age=60');
    }
}
