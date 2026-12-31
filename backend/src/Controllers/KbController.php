<?php
declare(strict_types=1);

namespace IcenvMeal\Controllers;

use IcenvMeal\Core\Audit;
use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class KbController
{
    private function normalizeFolderPath(string $raw): string
    {
        $clean = str_replace('\\', '/', trim($raw));
        $clean = trim($clean, "/ \t\n\r\0\x0B");
        if ($clean === '') {
            return '';
        }
        $segments = [];
        foreach (explode('/', $clean) as $part) {
            $part = trim($part);
            if ($part === '' || $part === '.' || $part === '..') {
                continue;
            }
            $segments[] = substr(preg_replace('/[^a-zA-Z0-9_\-À-ÿ ]/u', '', $part) ?? '', 0, 60);
        }
        return substr(implode('/', array_filter($segments)), 0, 180);
    }

    private function slugify(string $raw): string
    {
        $s = strtolower(trim($raw));
        $s = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s) ?: $s;
        $s = preg_replace('/[^a-z0-9]+/', '-', $s) ?? '';
        return substr(trim($s, '-'), 0, 80);
    }

    public function listArticles(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $isManager = Auth::hasRole($session, ['ADMIN', 'SECRETARIA']);
        $canSeeRestricted = Auth::hasRole($session, ['ADMIN', 'SECRETARIA', 'PRESBITERIO']);

        $where = [];
        if (!$isManager) {
            $where[] = 'is_published = 1';
        }
        if (!$canSeeRestricted) {
            $where[] = "access_scope = 'MEAL_ALL'";
        }

        $sql = 'SELECT slug, category, folder_path, sort_order, title, notice, access_scope, is_published, drive_url, synced_at
                FROM meal_kb_articles';
        if ($where !== []) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY folder_path ASC, sort_order ASC, title ASC';

        $rows = $pdo->query($sql)->fetchAll();
        return ResponseHelper::json($response, ['articles' => $rows], 200);
    }

    public function getArticle(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $slug = (string)($args['slug'] ?? '');
        $stmt = $pdo->prepare('SELECT * FROM meal_kb_articles WHERE slug = :slug');
        $stmt->execute([':slug' => $slug]);
        $row = $stmt->fetch();
        if (!$row) {
            return ResponseHelper::error($response, 'Ficha não encontrada.', 404);
        }

        $isManager = Auth::hasRole($session, ['ADMIN', 'SECRETARIA']);
        if (!(int)$row['is_published'] && !$isManager) {
            return ResponseHelper::error($response, 'Ficha não encontrada.', 404);
        }

        if ((string)$row['access_scope'] === 'PRESBITERIO_ONLY' && !Auth::hasRole($session, ['ADMIN', 'SECRETARIA', 'PRESBITERIO'])) {
            return ResponseHelper::error($response, 'Acesso restrito à Secretaria e ao Presbitério.', 403);
        }

        return ResponseHelper::json($response, ['article' => $row], 200);
    }

    public function createArticle(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }
        if (!Auth::hasRole($session, ['ADMIN', 'SECRETARIA'])) {
            return ResponseHelper::error($response, 'Apenas Administrador ou Secretaria podem gerenciar o acervo.', 403);
        }

        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $title = substr(trim((string)($body['title'] ?? '')), 0, 180);
        if ($title === '') {
            return ResponseHelper::error($response, 'Informe o título da ficha.', 422);
        }

        $slug = $this->slugify((string)($body['slug'] ?? '') !== '' ? (string)$body['slug'] : $title);
        if ($slug === '') {
            return ResponseHelper::error($response, 'Slug inválido para a ficha.', 422);
        }

        $exists = $pdo->prepare('SELECT slug FROM meal_kb_articles WHERE slug = :slug');
        $exists->execute([':slug' => $slug]);
        if ($exists->fetch()) {
            return ResponseHelper::error($response, 'Já existe uma ficha com este identificador.', 409);
        }

        $folderPath = $this->normalizeFolderPath((string)($body['folder_path'] ?? ''));
        $category = substr(strtoupper(trim((string)($body['category'] ?? 'GERAL'))), 0, 60) ?: 'GERAL';
        $notice = trim((string)($body['notice'] ?? ''));
        $scope = ($body['access_scope'] ?? 'MEAL_ALL') === 'PRESBITERIO_ONLY' ? 'PRESBITERIO_ONLY' : 'MEAL_ALL';
        $isPublished = array_key_exists('is_published', $body) ? ((int)$body['is_published'] ? 1 : 0) : 1;
        $sortOrder = max(0, min(9999, (int)($body['sort_order'] ?? 100)));
        $markdown = (string)($body['body_markdown'] ?? '');

        $stmt = $pdo->prepare(
            'INSERT INTO meal_kb_articles
             (slug, category, folder_path, sort_order, title, notice, access_scope, is_published, body_markdown, source_note, updated_by, synced_at)
             VALUES (:slug, :cat, :folder, :sort, :title, :notice, :scope, :pub, :body, :src, :uid, UTC_TIMESTAMP())'
        );
        $stmt->execute([
            ':slug' => $slug,
            ':cat' => $category,
            ':folder' => $folderPath,
            ':sort' => $sortOrder,
            ':title' => $title,
            ':notice' => $notice !== '' ? substr($notice, 0, 255) : null,
            ':scope' => $scope,
            ':pub' => $isPublished,
            ':body' => $markdown,
            ':src' => 'portal:' . $slug,
            ':uid' => (int)$session['id'],
        ]);

        Audit::log($pdo, 'KB_ARTICLE', 0, 'CREATE', (int)$session['id'], ['slug' => $slug, 'folder' => $folderPath]);
        return ResponseHelper::json($response, ['slug' => $slug], 201);
    }

    public function updateArticle(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }
        if (!Auth::hasRole($session, ['ADMIN', 'SECRETARIA'])) {
            return ResponseHelper::error($response, 'Apenas Administrador ou Secretaria podem gerenciar o acervo.', 403);
        }

        $slug = (string)($args['slug'] ?? '');
        $stmt = $pdo->prepare('SELECT * FROM meal_kb_articles WHERE slug = :slug');
        $stmt->execute([':slug' => $slug]);
        $current = $stmt->fetch();
        if (!$current) {
            return ResponseHelper::error($response, 'Ficha não encontrada.', 404);
        }

        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $title = array_key_exists('title', $body)
            ? substr(trim((string)$body['title']), 0, 180)
            : (string)$current['title'];
        if ($title === '') {
            return ResponseHelper::error($response, 'O título não pode ficar vazio.', 422);
        }

        $folderPath = array_key_exists('folder_path', $body)
            ? $this->normalizeFolderPath((string)$body['folder_path'])
            : (string)$current['folder_path'];
        $category = array_key_exists('category', $body)
            ? (substr(strtoupper(trim((string)$body['category'])), 0, 60) ?: 'GERAL')
            : (string)$current['category'];
        $notice = array_key_exists('notice', $body)
            ? (trim((string)$body['notice']) !== '' ? substr(trim((string)$body['notice']), 0, 255) : null)
            : $current['notice'];
        $scope = array_key_exists('access_scope', $body)
            ? (($body['access_scope'] === 'PRESBITERIO_ONLY') ? 'PRESBITERIO_ONLY' : 'MEAL_ALL')
            : (string)$current['access_scope'];
        $isPublished = array_key_exists('is_published', $body)
            ? ((int)$body['is_published'] ? 1 : 0)
            : (int)$current['is_published'];
        $sortOrder = array_key_exists('sort_order', $body)
            ? max(0, min(9999, (int)$body['sort_order']))
            : (int)$current['sort_order'];
        $markdown = array_key_exists('body_markdown', $body)
            ? (string)$body['body_markdown']
            : (string)$current['body_markdown'];

        $upd = $pdo->prepare(
            'UPDATE meal_kb_articles
             SET title = :title,
                 folder_path = :folder,
                 category = :cat,
                 notice = :notice,
                 access_scope = :scope,
                 is_published = :pub,
                 sort_order = :sort,
                 body_markdown = :body,
                 updated_by = :uid,
                 synced_at = UTC_TIMESTAMP()
             WHERE slug = :slug'
        );
        $upd->execute([
            ':title' => $title,
            ':folder' => $folderPath,
            ':cat' => $category,
            ':notice' => $notice,
            ':scope' => $scope,
            ':pub' => $isPublished,
            ':sort' => $sortOrder,
            ':body' => $markdown,
            ':uid' => (int)$session['id'],
            ':slug' => $slug,
        ]);

        Audit::log($pdo, 'KB_ARTICLE', 0, 'UPDATE', (int)$session['id'], [
            'slug' => $slug,
            'folder' => $folderPath,
            'scope' => $scope,
            'is_published' => $isPublished,
        ]);

        return ResponseHelper::json($response, ['ok' => true, 'slug' => $slug], 200);
    }

    public function deleteArticle(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }
        if (!Auth::hasRole($session, ['ADMIN', 'SECRETARIA'])) {
            return ResponseHelper::error($response, 'Apenas Administrador ou Secretaria podem gerenciar o acervo.', 403);
        }

        $slug = (string)($args['slug'] ?? '');
        $del = $pdo->prepare('DELETE FROM meal_kb_articles WHERE slug = :slug');
        $del->execute([':slug' => $slug]);
        if ($del->rowCount() === 0) {
            return ResponseHelper::error($response, 'Ficha não encontrada.', 404);
        }

        Audit::log($pdo, 'KB_ARTICLE', 0, 'DELETE', (int)$session['id'], ['slug' => $slug]);
        return ResponseHelper::json($response, ['ok' => true], 200);
    }

    public function listContacts(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        if (Auth::currentSession($pdo) === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $rows = $pdo->query(
            'SELECT id, category, provider, scope, reference_code, channel, notes
             FROM meal_contacts
             ORDER BY FIELD(category, "UTILIDADE", "MANUTENCAO", "SEGURANCA", "CONTABILIDADE"), provider ASC'
        )->fetchAll();

        return ResponseHelper::json($response, ['contacts' => $rows], 200);
    }
}
