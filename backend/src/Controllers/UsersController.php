<?php
declare(strict_types=1);

namespace IcenvMeal\Controllers;

use IcenvMeal\Core\Audit;
use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

final class UsersController
{
    private const ADMIN_ROLES = ['SECRETARIA', 'PRESBITERIO'];
    private const VALID_ROLES = ['SECRETARIA', 'PRESBITERIO', 'MEMBRO_MEAL', 'TESOUREIRO'];

    public function list(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }
        if (!Auth::hasRole($session, self::ADMIN_ROLES)) {
            return ResponseHelper::error($response, 'Acesso restrito à Secretaria e ao Presbitério.', 403);
        }

        $rows = $pdo->query(
            'SELECT id, name, email, role, active, mandate_end, created_at, updated_at
             FROM meal_users ORDER BY active DESC, name ASC'
        )->fetchAll();

        return ResponseHelper::json($response, ['users' => $rows], 200);
    }

    public function invite(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        if (!Auth::hasRole($session, self::ADMIN_ROLES)) {
            return ResponseHelper::error($response, 'Acesso restrito à Secretaria e ao Presbitério.', 403);
        }

        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $name = trim((string)($body['name'] ?? ''));
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $role = strtoupper(trim((string)($body['role'] ?? 'MEMBRO_MEAL')));
        $mandateEnd = $body['mandate_end'] ?? null;

        if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return ResponseHelper::error($response, 'Nome e e-mail válido são obrigatórios.', 422);
        }
        if (!in_array($role, self::VALID_ROLES, true)) {
            return ResponseHelper::error($response, 'Perfil inválido.', 422);
        }

        $check = $pdo->prepare('SELECT id FROM meal_users WHERE email = :email');
        $check->execute([':email' => $email]);
        if ($check->fetch()) {
            return ResponseHelper::error($response, 'Já existe um membro cadastrado com este e-mail.', 409);
        }

        $placeholderHash = Auth::hashPassword(bin2hex(random_bytes(24)));
        $stmt = $pdo->prepare(
            'INSERT INTO meal_users (name, email, password_hash, role, active, mandate_end)
             VALUES (:name, :email, :ph, :role, 1, :mandate_end)'
        );
        $stmt->execute([
            ':name' => $name,
            ':email' => $email,
            ':ph' => $placeholderHash,
            ':role' => $role,
            ':mandate_end' => $mandateEnd ?: null,
        ]);
        $newUserId = (int)$pdo->lastInsertId();
        $inviteToken = Auth::createPasswordToken($pdo, $newUserId, 'INVITE');
        Audit::log($pdo, 'USER', $newUserId, 'INVITED', (int)$session['id'], ['role' => $role, 'email' => $email]);

        $origin = rtrim($_ENV['APP_ORIGIN'] ?? 'https://meal.icenvsp.com.br', '/');
        return ResponseHelper::json($response, [
            'id' => $newUserId,
            'invite_url' => $origin . '/definir-senha?token=' . $inviteToken,
            'expires_in_hours' => 72,
        ], 201);
    }

    public function update(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        if (!Auth::hasRole($session, self::ADMIN_ROLES)) {
            return ResponseHelper::error($response, 'Acesso restrito à Secretaria e ao Presbitério.', 403);
        }

        $targetId = (int)($args['id'] ?? 0);
        $stmt = $pdo->prepare('SELECT id, role, active FROM meal_users WHERE id = :id');
        $stmt->execute([':id' => $targetId]);
        $target = $stmt->fetch();
        if (!$target) {
            return ResponseHelper::error($response, 'Membro não encontrado.', 404);
        }

        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $newRole = isset($body['role']) ? strtoupper(trim((string)$body['role'])) : (string)$target['role'];
        $newActive = isset($body['active']) ? ((bool)$body['active'] ? 1 : 0) : (int)$target['active'];
        $newMandate = array_key_exists('mandate_end', $body) ? ($body['mandate_end'] ?: null) : null;

        if (!in_array($newRole, self::VALID_ROLES, true)) {
            return ResponseHelper::error($response, 'Perfil inválido.', 422);
        }

        $wasAdmin = in_array((string)$target['role'], self::ADMIN_ROLES, true) && (int)$target['active'] === 1;
        $willBeAdmin = in_array($newRole, self::ADMIN_ROLES, true) && $newActive === 1;

        if ($wasAdmin && !$willBeAdmin) {
            $count = (int)$pdo->query(
                "SELECT COUNT(*) FROM meal_users WHERE active = 1 AND role IN ('SECRETARIA', 'PRESBITERIO')"
            )->fetchColumn();
            if ($count <= 1) {
                return ResponseHelper::error(
                    $response,
                    'Não é permitido desativar ou rebaixar o último administrador ativo.',
                    409
                );
            }
        }

        $fields = 'role = :role, active = :active';
        $params = [':role' => $newRole, ':active' => $newActive, ':id' => $targetId];
        if (array_key_exists('mandate_end', $body)) {
            $fields .= ', mandate_end = :mandate_end';
            $params[':mandate_end'] = $newMandate;
        }
        $upd = $pdo->prepare("UPDATE meal_users SET $fields WHERE id = :id");
        $upd->execute($params);

        if ($newActive === 0 || $newRole !== (string)$target['role']) {
            Auth::revokeUserSessions($pdo, $targetId);
        }

        Audit::log($pdo, 'USER', $targetId, 'UPDATED', (int)$session['id'], [
            'role' => $newRole,
            'active' => $newActive,
        ]);

        return ResponseHelper::json($response, ['ok' => true], 200);
    }
}
