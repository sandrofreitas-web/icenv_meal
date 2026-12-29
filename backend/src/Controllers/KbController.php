<?php
declare(strict_types=1);

namespace IcenvMeal\Controllers;

use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class KbController
{
    public function listArticles(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $canSeeRestricted = Auth::hasRole($session, ['SECRETARIA', 'PRESBITERIO']);
        $sql = 'SELECT slug, category, title, notice, access_scope, drive_url, synced_at
                FROM meal_kb_articles';
        if (!$canSeeRestricted) {
            $sql .= " WHERE access_scope = 'MEAL_ALL'";
        }
        $sql .= ' ORDER BY FIELD(category, "MEMORIA", "GOVERNANCA", "MINISTERIAL", "MEMBRESIA"), title ASC';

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

        if ((string)$row['access_scope'] === 'PRESBITERIO_ONLY' && !Auth::hasRole($session, ['SECRETARIA', 'PRESBITERIO'])) {
            return ResponseHelper::error($response, 'Acesso restrito à Secretaria e ao Presbitério.', 403);
        }

        return ResponseHelper::json($response, ['article' => $row], 200);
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
