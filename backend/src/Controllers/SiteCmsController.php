<?php
declare(strict_types=1);

namespace IcenvMeal\Controllers;

use finfo;
use IcenvMeal\Core\Audit;
use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Message\UploadedFileInterface;

final class SiteCmsController
{
    private const ADMIN_ROLES = ['ADMIN', 'SECRETARIA', 'PRESBITERIO'];
    private const ALLOWED_MESSAGE_STATUS = ['unread', 'read', 'answered', 'archived'];
    private const ALLOWED_MEDIA_MIMES = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];
    private const MAX_MEDIA_BYTES = 5242880; // 5 MB

    /**
     * @return array<string, mixed>|null
     */
    private function requireAdmin(Request $request, Response &$response): ?array
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        if ($session === null) {
            $response = ResponseHelper::error($response, 'Não autenticado.', 401);
            return null;
        }
        if (!Auth::hasRole($session, self::ADMIN_ROLES)) {
            $response = ResponseHelper::error($response, 'Acesso restrito à Secretaria e ao Presbitério.', 403);
            return null;
        }
        return $session;
    }

    // ==================== SERMOES ====================

    public function listSermons(Request $request, Response $response): Response
    {
        if ($this->requireAdmin($request, $response) === null) {
            return $response;
        }
        $rows = Database::get()
            ->query('SELECT * FROM site_sermons ORDER BY sermon_date DESC, id DESC LIMIT 200')
            ->fetchAll();

        $sermons = array_map(static function (array $r): array {
            $r['id'] = (int)$r['id'];
            return $r;
        }, $rows);

        return ResponseHelper::json($response, ['sermons' => $sermons], 200);
    }

    public function saveSermon(Request $request, Response $response, array $args): Response
    {
        $session = $this->requireAdmin($request, $response);
        if ($session === null) {
            return $response;
        }

        $pdo = Database::get();
        $id = isset($args['id']) ? (int)$args['id'] : 0;
        $body = ResponseHelper::readJsonBody((string)$request->getBody());

        $titlePt = trim((string)($body['title_pt'] ?? ''));
        $seriesPt = trim((string)($body['series_pt'] ?? ''));
        $preacherPt = trim((string)($body['preacher_pt'] ?? ''));
        $sermonDate = trim((string)($body['sermon_date'] ?? $body['date'] ?? ''));

        if ($titlePt === '' || $seriesPt === '' || $preacherPt === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $sermonDate)) {
            return ResponseHelper::error($response, 'Título, série, pregador e data (AAAA-MM-DD) são obrigatórios.', 422);
        }

        $params = [
            ':title_pt' => $titlePt,
            ':title_en' => $this->nullableTrim($body['title_en'] ?? null),
            ':series_pt' => $seriesPt,
            ':series_en' => $this->nullableTrim($body['series_en'] ?? null),
            ':preacher_pt' => $preacherPt,
            ':preacher_en' => $this->nullableTrim($body['preacher_en'] ?? null),
            ':sermon_date' => $sermonDate,
            ':theme_pt' => $this->nullableTrim($body['theme_pt'] ?? null),
            ':theme_en' => $this->nullableTrim($body['theme_en'] ?? null),
            ':duration' => $this->nullableTrim($body['duration'] ?? null),
            ':video_url' => $this->nullableTrim($body['video_url'] ?? null),
            ':image_url' => $this->nullableTrim($body['image_url'] ?? null),
            ':verse' => $this->nullableTrim($body['verse'] ?? null),
            ':uid' => (int)$session['id'],
        ];

        if ($id > 0) {
            $params[':id'] = $id;
            $stmt = $pdo->prepare(
                'UPDATE site_sermons
                 SET title_pt = :title_pt, title_en = :title_en,
                     series_pt = :series_pt, series_en = :series_en,
                     preacher_pt = :preacher_pt, preacher_en = :preacher_en,
                     sermon_date = :sermon_date, theme_pt = :theme_pt, theme_en = :theme_en,
                     duration = :duration, video_url = :video_url, image_url = :image_url,
                     verse = :verse, updated_by = :uid
                 WHERE id = :id'
            );
            $stmt->execute($params);
            Audit::log($pdo, 'SITE_SERMON', $id, 'UPDATED', (int)$session['id']);
            return ResponseHelper::json($response, ['ok' => true, 'id' => $id], 200);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO site_sermons (title_pt, title_en, series_pt, series_en, preacher_pt, preacher_en, sermon_date, theme_pt, theme_en, duration, video_url, image_url, verse, created_by, updated_by)
             VALUES (:title_pt, :title_en, :series_pt, :series_en, :preacher_pt, :preacher_en, :sermon_date, :theme_pt, :theme_en, :duration, :video_url, :image_url, :verse, :uid, :uid)'
        );
        $stmt->execute($params);
        $newId = (int)$pdo->lastInsertId();
        Audit::log($pdo, 'SITE_SERMON', $newId, 'CREATED', (int)$session['id']);
        return ResponseHelper::json($response, ['ok' => true, 'id' => $newId], 201);
    }

    public function deleteSermon(Request $request, Response $response, array $args): Response
    {
        $session = $this->requireAdmin($request, $response);
        if ($session === null) {
            return $response;
        }
        $pdo = Database::get();
        $id = (int)($args['id'] ?? 0);
        $pdo->prepare('DELETE FROM site_sermons WHERE id = :id')->execute([':id' => $id]);
        Audit::log($pdo, 'SITE_SERMON', $id, 'DELETED', (int)$session['id']);
        return ResponseHelper::json($response, ['ok' => true], 200);
    }

    // ==================== CULTOS / AGENDA SEMANAL ====================

    public function listSchedules(Request $request, Response $response): Response
    {
        if ($this->requireAdmin($request, $response) === null) {
            return $response;
        }
        $rows = Database::get()
            ->query('SELECT * FROM site_schedules ORDER BY sort_order ASC, id ASC LIMIT 100')
            ->fetchAll();

        $schedules = array_map(static function (array $r): array {
            $r['id'] = (int)$r['id'];
            $r['sort_order'] = (int)$r['sort_order'];
            $r['active'] = (int)$r['active'];
            return $r;
        }, $rows);

        return ResponseHelper::json($response, ['schedules' => $schedules], 200);
    }

    public function saveSchedule(Request $request, Response $response, array $args): Response
    {
        $session = $this->requireAdmin($request, $response);
        if ($session === null) {
            return $response;
        }

        $pdo = Database::get();
        $id = isset($args['id']) ? (int)$args['id'] : 0;
        $body = ResponseHelper::readJsonBody((string)$request->getBody());

        $dayTimePt = trim((string)($body['day_time_pt'] ?? ''));
        $titlePt = trim((string)($body['title_pt'] ?? ''));
        if ($dayTimePt === '' || $titlePt === '') {
            return ResponseHelper::error($response, 'Dia/horário e título são obrigatórios.', 422);
        }

        $params = [
            ':day_time_pt' => $dayTimePt,
            ':day_time_en' => $this->nullableTrim($body['day_time_en'] ?? null),
            ':title_pt' => $titlePt,
            ':title_en' => $this->nullableTrim($body['title_en'] ?? null),
            ':description_pt' => $this->nullableTrim($body['description_pt'] ?? null),
            ':description_en' => $this->nullableTrim($body['description_en'] ?? null),
            ':sort_order' => (int)($body['sort_order'] ?? 1),
            ':active' => array_key_exists('active', $body) ? ($body['active'] ? 1 : 0) : 1,
            ':uid' => (int)$session['id'],
        ];

        if ($id > 0) {
            $params[':id'] = $id;
            $pdo->prepare(
                'UPDATE site_schedules
                 SET day_time_pt = :day_time_pt, day_time_en = :day_time_en,
                     title_pt = :title_pt, title_en = :title_en,
                     description_pt = :description_pt, description_en = :description_en,
                     sort_order = :sort_order, active = :active, updated_by = :uid
                 WHERE id = :id'
            )->execute($params);
            Audit::log($pdo, 'SITE_SCHEDULE', $id, 'UPDATED', (int)$session['id']);
            return ResponseHelper::json($response, ['ok' => true, 'id' => $id], 200);
        }

        $pdo->prepare(
            'INSERT INTO site_schedules (day_time_pt, day_time_en, title_pt, title_en, description_pt, description_en, sort_order, active, created_by, updated_by)
             VALUES (:day_time_pt, :day_time_en, :title_pt, :title_en, :description_pt, :description_en, :sort_order, :active, :uid, :uid)'
        )->execute($params);
        $newId = (int)$pdo->lastInsertId();
        Audit::log($pdo, 'SITE_SCHEDULE', $newId, 'CREATED', (int)$session['id']);
        return ResponseHelper::json($response, ['ok' => true, 'id' => $newId], 201);
    }

    public function deleteSchedule(Request $request, Response $response, array $args): Response
    {
        $session = $this->requireAdmin($request, $response);
        if ($session === null) {
            return $response;
        }
        $pdo = Database::get();
        $id = (int)($args['id'] ?? 0);
        $pdo->prepare('DELETE FROM site_schedules WHERE id = :id')->execute([':id' => $id]);
        Audit::log($pdo, 'SITE_SCHEDULE', $id, 'DELETED', (int)$session['id']);
        return ResponseHelper::json($response, ['ok' => true], 200);
    }

    // ==================== CARROSSEL HOME ====================

    public function listCarousel(Request $request, Response $response): Response
    {
        if ($this->requireAdmin($request, $response) === null) {
            return $response;
        }
        $rows = Database::get()
            ->query('SELECT * FROM site_carousel_slides ORDER BY sort_order ASC, id ASC LIMIT 50')
            ->fetchAll();

        $slides = array_map(static function (array $r): array {
            $r['id'] = (int)$r['id'];
            $r['sort_order'] = (int)$r['sort_order'];
            $r['active'] = (int)$r['active'];
            return $r;
        }, $rows);

        return ResponseHelper::json($response, ['slides' => $slides], 200);
    }

    public function saveCarousel(Request $request, Response $response, array $args): Response
    {
        $session = $this->requireAdmin($request, $response);
        if ($session === null) {
            return $response;
        }

        $pdo = Database::get();
        $id = isset($args['id']) ? (int)$args['id'] : 0;
        $body = ResponseHelper::readJsonBody((string)$request->getBody());

        $tagPt = trim((string)($body['tag_pt'] ?? ''));
        $titlePt = trim((string)($body['title_pt'] ?? ''));
        $imageUrl = trim((string)($body['image_url'] ?? ''));
        if ($tagPt === '' || $titlePt === '' || $imageUrl === '') {
            return ResponseHelper::error($response, 'Tag, título e imagem são obrigatórios.', 422);
        }

        $params = [
            ':tag_pt' => $tagPt,
            ':tag_en' => $this->nullableTrim($body['tag_en'] ?? null),
            ':title_pt' => $titlePt,
            ':title_en' => $this->nullableTrim($body['title_en'] ?? null),
            ':description_pt' => $this->nullableTrim($body['description_pt'] ?? null),
            ':description_en' => $this->nullableTrim($body['description_en'] ?? null),
            ':button_text_pt' => trim((string)($body['button_text_pt'] ?? 'Saiba Mais')) ?: 'Saiba Mais',
            ':button_text_en' => $this->nullableTrim($body['button_text_en'] ?? 'Learn More'),
            ':button_link' => trim((string)($body['button_link'] ?? 'eventos')) ?: 'eventos',
            ':image_url' => $imageUrl,
            ':sort_order' => (int)($body['sort_order'] ?? 1),
            ':active' => array_key_exists('active', $body) ? ($body['active'] ? 1 : 0) : 1,
            ':uid' => (int)$session['id'],
        ];

        if ($id > 0) {
            $params[':id'] = $id;
            $pdo->prepare(
                'UPDATE site_carousel_slides
                 SET tag_pt = :tag_pt, tag_en = :tag_en,
                     title_pt = :title_pt, title_en = :title_en,
                     description_pt = :description_pt, description_en = :description_en,
                     button_text_pt = :button_text_pt, button_text_en = :button_text_en,
                     button_link = :button_link, image_url = :image_url,
                     sort_order = :sort_order, active = :active, updated_by = :uid
                 WHERE id = :id'
            )->execute($params);
            Audit::log($pdo, 'SITE_CAROUSEL', $id, 'UPDATED', (int)$session['id']);
            return ResponseHelper::json($response, ['ok' => true, 'id' => $id], 200);
        }

        $pdo->prepare(
            'INSERT INTO site_carousel_slides (tag_pt, tag_en, title_pt, title_en, description_pt, description_en, button_text_pt, button_text_en, button_link, image_url, sort_order, active, created_by, updated_by)
             VALUES (:tag_pt, :tag_en, :title_pt, :title_en, :description_pt, :description_en, :button_text_pt, :button_text_en, :button_link, :image_url, :sort_order, :active, :uid, :uid)'
        )->execute($params);
        $newId = (int)$pdo->lastInsertId();
        Audit::log($pdo, 'SITE_CAROUSEL', $newId, 'CREATED', (int)$session['id']);
        return ResponseHelper::json($response, ['ok' => true, 'id' => $newId], 201);
    }

    public function deleteCarousel(Request $request, Response $response, array $args): Response
    {
        $session = $this->requireAdmin($request, $response);
        if ($session === null) {
            return $response;
        }
        $pdo = Database::get();
        $id = (int)($args['id'] ?? 0);
        $pdo->prepare('DELETE FROM site_carousel_slides WHERE id = :id')->execute([':id' => $id]);
        Audit::log($pdo, 'SITE_CAROUSEL', $id, 'DELETED', (int)$session['id']);
        return ResponseHelper::json($response, ['ok' => true], 200);
    }

    // ==================== MENSAGENS / ORACOES (SECRETARIA + PRESBITERIO) ====================

    public function listMessages(Request $request, Response $response): Response
    {
        if ($this->requireAdmin($request, $response) === null) {
            return $response;
        }
        $q = $request->getQueryParams();
        $status = trim((string)($q['status'] ?? ''));

        $pdo = Database::get();
        if ($status !== '' && in_array($status, self::ALLOWED_MESSAGE_STATUS, true)) {
            $stmt = $pdo->prepare(
                'SELECT id, name, email, phone, subject, message, status, notes, created_at, updated_at
                 FROM site_messages
                 WHERE status = :status
                 ORDER BY created_at DESC, id DESC
                 LIMIT 300'
            );
            $stmt->execute([':status' => $status]);
        } else {
            $stmt = $pdo->query(
                'SELECT id, name, email, phone, subject, message, status, notes, created_at, updated_at
                 FROM site_messages
                 ORDER BY created_at DESC, id DESC
                 LIMIT 300'
            );
        }

        $messages = array_map(static function (array $r): array {
            $r['id'] = (int)$r['id'];
            return $r;
        }, $stmt->fetchAll());

        return ResponseHelper::json($response, ['messages' => $messages], 200);
    }

    public function updateMessage(Request $request, Response $response, array $args): Response
    {
        $session = $this->requireAdmin($request, $response);
        if ($session === null) {
            return $response;
        }
        $pdo = Database::get();
        $id = (int)($args['id'] ?? 0);

        $stmt = $pdo->prepare('SELECT status, notes FROM site_messages WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            return ResponseHelper::error($response, 'Mensagem não encontrada.', 404);
        }

        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $status = isset($body['status']) ? strtolower(trim((string)$body['status'])) : (string)$existing['status'];
        if (!in_array($status, self::ALLOWED_MESSAGE_STATUS, true)) {
            return ResponseHelper::error($response, 'Status inválido.', 422);
        }
        $notes = array_key_exists('notes', $body) ? $this->nullableTrim($body['notes']) : $existing['notes'];

        $pdo->prepare(
            'UPDATE site_messages SET status = :status, notes = :notes, updated_by = :uid WHERE id = :id'
        )->execute([
            ':status' => $status,
            ':notes' => $notes,
            ':uid' => (int)$session['id'],
            ':id' => $id,
        ]);
        Audit::log($pdo, 'SITE_MESSAGE', $id, 'UPDATED', (int)$session['id'], ['status' => $status]);
        return ResponseHelper::json($response, ['ok' => true], 200);
    }

    public function deleteMessage(Request $request, Response $response, array $args): Response
    {
        $session = $this->requireAdmin($request, $response);
        if ($session === null) {
            return $response;
        }
        $pdo = Database::get();
        $id = (int)($args['id'] ?? 0);
        $pdo->prepare('DELETE FROM site_messages WHERE id = :id')->execute([':id' => $id]);
        Audit::log($pdo, 'SITE_MESSAGE', $id, 'DELETED', (int)$session['id']);
        return ResponseHelper::json($response, ['ok' => true], 200);
    }

    // ==================== UPLOAD DE MIDIA PUBLICA ====================

    public function uploadMedia(Request $request, Response $response): Response
    {
        $session = $this->requireAdmin($request, $response);
        if ($session === null) {
            return $response;
        }

        $files = $request->getUploadedFiles();
        $file = $files['file'] ?? null;
        if (!$file instanceof UploadedFileInterface || $file->getError() !== UPLOAD_ERR_OK) {
            return ResponseHelper::error($response, 'Envie uma imagem válida no campo file.', 422);
        }

        $size = (int)$file->getSize();
        if ($size <= 0 || $size > self::MAX_MEDIA_BYTES) {
            return ResponseHelper::error($response, 'A imagem deve ter no máximo 5 MB.', 422);
        }

        $tmpPath = tempnam(sys_get_temp_dir(), 'icenv_media_');
        if ($tmpPath === false) {
            return ResponseHelper::error($response, 'Falha interna ao preparar upload.', 500);
        }

        try {
            $file->moveTo($tmpPath);
            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $mime = (string)$finfo->file($tmpPath);
            if (!isset(self::ALLOWED_MEDIA_MIMES[$mime])) {
                return ResponseHelper::error($response, 'Formato não suportado. Envie JPG, PNG ou WebP.', 422);
            }

            $ext = self::ALLOWED_MEDIA_MIMES[$mime];
            $filename = bin2hex(random_bytes(16)) . '.' . $ext;

            $mediaDir = rtrim((string)($_ENV['PUBLIC_MEDIA_PATH'] ?? ''), '/\\');
            if ($mediaDir === '') {
                $scriptDir = isset($_SERVER['SCRIPT_FILENAME']) ? dirname((string)$_SERVER['SCRIPT_FILENAME']) : dirname(__DIR__, 2);
                $mediaDir = dirname($scriptDir) . DIRECTORY_SEPARATOR . 'media';
            }
            if (!is_dir($mediaDir) && !mkdir($mediaDir, 0755, true) && !is_dir($mediaDir)) {
                return ResponseHelper::error($response, 'Não foi possível criar o diretório de mídia.', 500);
            }

            $dest = $mediaDir . DIRECTORY_SEPARATOR . $filename;
            if (!rename($tmpPath, $dest)) {
                return ResponseHelper::error($response, 'Falha ao salvar imagem.', 500);
            }
            @chmod($dest, 0644);

            $baseOrigin = rtrim((string)($_ENV['APP_ORIGIN'] ?? 'https://meal.icenvsp.com.br'), '/');
            $url = $baseOrigin . '/media/' . $filename;
            Audit::log($pdo = Database::get(), 'SITE_MEDIA', 0, 'UPLOADED', (int)$session['id'], ['file' => $filename, 'mime' => $mime]);

            return ResponseHelper::json($response, ['ok' => true, 'url' => $url, 'filename' => $filename], 201);
        } finally {
            if (is_file($tmpPath)) {
                @unlink($tmpPath);
            }
        }
    }

    private function nullableTrim(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        $trimmed = trim((string)$value);
        return $trimmed !== '' ? $trimmed : null;
    }
}
