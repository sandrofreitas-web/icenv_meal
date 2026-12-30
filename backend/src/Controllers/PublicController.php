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
use Throwable;

final class PublicController
{
    private const ALLOWED_MESSAGE_SUBJECTS = ['info', 'prayer', 'pastoral', 'admin', 'ministries'];
    private const RATE_LIMIT_MAX_PER_WINDOW = 5;
    private const RATE_LIMIT_WINDOW_MINUTES = 10;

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
            "SELECT id, title, description_public, starts_at, ends_at, location_label, image_url, category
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
            'image_url' => $r['image_url'] ?: null,
            'category' => (string)($r['category'] ?? 'proximos'),
        ], $rows);

        return ResponseHelper::json($response, ['events' => $events], 200)
            ->withHeader('Cache-Control', 'public, max-age=60');
    }

    public function publicSermons(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $stmt = $pdo->query(
            'SELECT id, title_pt, title_en, series_pt, series_en, preacher_pt, preacher_en,
                    sermon_date, theme_pt, theme_en, duration, video_url, image_url, verse
             FROM site_sermons
             ORDER BY sermon_date DESC, id DESC
             LIMIT 100'
        );
        $rows = $stmt->fetchAll();

        $sermons = array_map(static fn(array $r): array => [
            'id' => (int)$r['id'],
            'title_pt' => (string)$r['title_pt'],
            'title_en' => $r['title_en'] ?: null,
            'series_pt' => (string)$r['series_pt'],
            'series_en' => $r['series_en'] ?: null,
            'preacher_pt' => (string)$r['preacher_pt'],
            'preacher_en' => $r['preacher_en'] ?: null,
            'date' => (string)$r['sermon_date'],
            'theme_pt' => $r['theme_pt'] ?: null,
            'theme_en' => $r['theme_en'] ?: null,
            'duration' => $r['duration'] ?: null,
            'video_url' => $r['video_url'] ?: null,
            'image_url' => $r['image_url'] ?: null,
            'verse' => $r['verse'] ?: null,
        ], $rows);

        return ResponseHelper::json($response, ['sermons' => $sermons], 200)
            ->withHeader('Cache-Control', 'public, max-age=60');
    }

    public function publicSchedules(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $stmt = $pdo->query(
            'SELECT id, day_time_pt, day_time_en, title_pt, title_en, description_pt, description_en, sort_order
             FROM site_schedules
             WHERE active = 1
             ORDER BY sort_order ASC, id ASC
             LIMIT 50'
        );
        $rows = $stmt->fetchAll();

        $schedules = array_map(static fn(array $r): array => [
            'id' => (int)$r['id'],
            'day_time_pt' => (string)$r['day_time_pt'],
            'day_time_en' => $r['day_time_en'] ?: null,
            'title_pt' => (string)$r['title_pt'],
            'title_en' => $r['title_en'] ?: null,
            'description_pt' => $r['description_pt'] ?: null,
            'description_en' => $r['description_en'] ?: null,
            'sort_order' => (int)$r['sort_order'],
        ], $rows);

        return ResponseHelper::json($response, ['schedules' => $schedules], 200)
            ->withHeader('Cache-Control', 'public, max-age=60');
    }

    public function publicCarousel(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $stmt = $pdo->query(
            'SELECT id, tag_pt, tag_en, title_pt, title_en, description_pt, description_en,
                    button_text_pt, button_text_en, button_link, image_url, sort_order
             FROM site_carousel_slides
             WHERE active = 1
             ORDER BY sort_order ASC, id ASC
             LIMIT 20'
        );
        $rows = $stmt->fetchAll();

        $slides = array_map(static fn(array $r): array => [
            'id' => (int)$r['id'],
            'tag_pt' => (string)$r['tag_pt'],
            'tag_en' => $r['tag_en'] ?: null,
            'title_pt' => (string)$r['title_pt'],
            'title_en' => $r['title_en'] ?: null,
            'description_pt' => $r['description_pt'] ?: null,
            'description_en' => $r['description_en'] ?: null,
            'button_text_pt' => (string)$r['button_text_pt'],
            'button_text_en' => $r['button_text_en'] ?: null,
            'button_link' => (string)$r['button_link'],
            'image_url' => (string)$r['image_url'],
            'sort_order' => (int)$r['sort_order'],
        ], $rows);

        return ResponseHelper::json($response, ['slides' => $slides], 200)
            ->withHeader('Cache-Control', 'public, max-age=60');
    }

    public function submitMessage(Request $request, Response $response): Response
    {
        $body = ResponseHelper::readJsonBody((string)$request->getBody());

        // Campo honeypot invisivel para bloquear bots simples
        if (trim((string)($body['website'] ?? '')) !== '') {
            return ResponseHelper::json($response, ['ok' => true], 201);
        }

        $name = trim((string)($body['name'] ?? ''));
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $phone = trim((string)($body['phone'] ?? ''));
        $subject = strtolower(trim((string)($body['subject'] ?? 'info')));
        $message = trim((string)($body['message'] ?? ''));

        if ($name === '' || mb_strlen($name) > 150) {
            return ResponseHelper::error($response, 'Informe um nome válido (até 150 caracteres).', 422);
        }
        if ($email === '' || mb_strlen($email) > 190 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return ResponseHelper::error($response, 'Informe um e-mail válido.', 422);
        }
        if (mb_strlen($phone) > 40) {
            return ResponseHelper::error($response, 'Telefone inválido.', 422);
        }
        if (!in_array($subject, self::ALLOWED_MESSAGE_SUBJECTS, true)) {
            $subject = 'info';
        }
        if ($message === '' || mb_strlen($message) < 5 || mb_strlen($message) > 4000) {
            return ResponseHelper::error($response, 'A mensagem deve ter entre 5 e 4000 caracteres.', 422);
        }

        $pdo = Database::get();
        $ipHash = hash('sha256', Auth::clientIp() . '|' . ($_ENV['APP_ORIGIN'] ?? 'icenvsp'));
        $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
        $cutoff = $now->modify('-' . self::RATE_LIMIT_WINDOW_MINUTES . ' minutes')->format('Y-m-d H:i:s');

        $pdo->prepare('DELETE FROM site_message_rate_limits WHERE created_at < :cutoff')
            ->execute([':cutoff' => $cutoff]);

        $countStmt = $pdo->prepare(
            'SELECT COUNT(*) FROM site_message_rate_limits WHERE ip_hash = :ip AND created_at >= :cutoff'
        );
        $countStmt->execute([':ip' => $ipHash, ':cutoff' => $cutoff]);
        if ((int)$countStmt->fetchColumn() >= self::RATE_LIMIT_MAX_PER_WINDOW) {
            return ResponseHelper::error(
                $response,
                'Muitas mensagens enviadas em sequência. Aguarde alguns minutos e tente novamente.',
                429
            );
        }

        $ins = $pdo->prepare(
            "INSERT INTO site_messages (name, email, phone, subject, message, status, ip_hash)
             VALUES (:name, :email, :phone, :subject, :message, 'unread', :ip_hash)"
        );
        $ins->execute([
            ':name' => $name,
            ':email' => $email,
            ':phone' => $phone !== '' ? $phone : null,
            ':subject' => $subject,
            ':message' => $message,
            ':ip_hash' => $ipHash,
        ]);
        $id = (int)$pdo->lastInsertId();

        $pdo->prepare('INSERT INTO site_message_rate_limits (ip_hash) VALUES (:ip)')
            ->execute([':ip' => $ipHash]);

        return ResponseHelper::json($response, ['ok' => true, 'id' => $id], 201);
    }
}
