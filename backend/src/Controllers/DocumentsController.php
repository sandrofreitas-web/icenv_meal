<?php
declare(strict_types=1);

namespace IcenvMeal\Controllers;

use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class DocumentsController
{
    public function download(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $id = (int)($args['id'] ?? 0);
        $stmt = $pdo->prepare(
            'SELECT d.*, m.access_scope
             FROM meal_documents d
             LEFT JOIN meal_minutes m ON m.id = d.minute_id
             WHERE d.id = :id'
        );
        $stmt->execute([':id' => $id]);
        $doc = $stmt->fetch();
        if (!$doc) {
            return ResponseHelper::error($response, 'Documento não encontrado.', 404);
        }

        if (($doc['access_scope'] ?? 'MEAL_ALL') === 'PRESBITERIO_ONLY' && !Auth::hasRole($session, ['ADMIN', 'PRESBITERIO', 'SECRETARIA'])) {
            return ResponseHelper::error($response, 'Acesso restrito ao Presbitério.', 403);
        }

        $storageDir = rtrim((string)($_ENV['PRIVATE_STORAGE_PATH'] ?? ''), '/\\');
        $safeRel = basename((string)$doc['storage_rel_path']);
        $fullPath = $storageDir . DIRECTORY_SEPARATOR . $safeRel;
        if (!is_file($fullPath)) {
            return ResponseHelper::error($response, 'Arquivo ausente no servidor.', 404);
        }

        $actualHash = (string)hash_file('sha256', $fullPath);
        if (!hash_equals((string)$doc['sha256'], $actualHash)) {
            return ResponseHelper::error($response, 'Falha de integridade do arquivo (SHA-256 divergente).', 500);
        }

        $safeName = preg_replace('/[^a-zA-Z0-9._ -]/', '_', (string)$doc['original_name']) ?: 'documento.pdf';
        $bytes = file_get_contents($fullPath);
        if ($bytes === false) {
            return ResponseHelper::error($response, 'Falha ao ler arquivo.', 500);
        }

        $q = $request->getQueryParams();
        $disposition = (($q['inline'] ?? '') === '1') ? 'inline' : 'attachment';

        $response->getBody()->write($bytes);
        return $response
            ->withStatus(200)
            ->withHeader('Content-Type', (string)$doc['mime_type'])
            ->withHeader('Content-Disposition', $disposition . '; filename="' . $safeName . '"')
            ->withHeader('X-Content-Type-Options', 'nosniff')
            ->withHeader('Cache-Control', 'private, no-store');
    }
}
