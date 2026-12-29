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

final class AuthController
{
    public function csrf(Request $request, Response $response): Response
    {
        $existing = (string)($_COOKIE[Auth::PRE_CSRF_COOKIE] ?? '');
        $token = strlen($existing) >= 32 ? $existing : bin2hex(random_bytes(32));
        Auth::setCookie(Auth::PRE_CSRF_COOKIE, $token, time() + 3600, true);
        return ResponseHelper::json($response, ['csrf_token' => $token], 200);
    }

    public function login(Request $request, Response $response): Response
    {
        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $email = strtolower(trim((string)($body['email'] ?? '')));
        $password = (string)($body['password'] ?? '');

        if ($email === '' || $password === '') {
            return ResponseHelper::error($response, 'Informe e-mail e senha.', 422);
        }

        $pdo = Database::get();
        $ip = Auth::clientIp();

        if (Auth::isLockedOut($pdo, $email, $ip)) {
            return ResponseHelper::error($response, 'Muitas tentativas. Aguarde 15 minutos antes de tentar novamente.', 429);
        }

        $stmt = $pdo->prepare(
            'SELECT id, name, email, password_hash, role, active, mandate_end
             FROM meal_users WHERE email = :email'
        );
        $stmt->execute([':email' => $email]);
        $user = $stmt->fetch();

        if (!$user || !(int)$user['active'] || !Auth::verifyPassword($password, (string)$user['password_hash'])) {
            Auth::registerFailedLogin($pdo, $email, $ip);
            return ResponseHelper::error($response, 'E-mail ou senha inválidos.', 401);
        }

        Auth::clearFailedLogins($pdo, $email, $ip);
        Auth::destroyCurrentSession($pdo); // rotação contra session fixation
        $session = Auth::createSession($pdo, (int)$user['id']);
        Audit::log($pdo, 'USER', (int)$user['id'], 'LOGIN', (int)$user['id']);

        return ResponseHelper::json($response, [
            'user' => [
                'id' => (int)$user['id'],
                'name' => (string)$user['name'],
                'email' => (string)$user['email'],
                'role' => (string)$user['role'],
                'mandate_end' => $user['mandate_end'],
            ],
            'csrf_token' => $session['csrf_token'],
        ], 200);
    }

    public function logout(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session !== null) {
            Audit::log($pdo, 'USER', (int)$session['id'], 'LOGOUT', (int)$session['id']);
        }
        Auth::destroyCurrentSession($pdo);
        return ResponseHelper::json($response, ['ok' => true], 200);
    }

    public function me(Request $request, Response $response): Response
    {
        $session = Auth::currentSession(Database::get());
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }
        return ResponseHelper::json($response, [
            'user' => [
                'id' => (int)$session['id'],
                'name' => (string)$session['name'],
                'email' => (string)$session['email'],
                'role' => (string)$session['role'],
                'mandate_end' => $session['mandate_end'],
            ],
            'csrf_token' => (string)$session['csrf_token'],
        ], 200);
    }

    public function requestReset(Request $request, Response $response): Response
    {
        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $email = strtolower(trim((string)($body['email'] ?? '')));

        if ($email !== '') {
            $pdo = Database::get();
            $stmt = $pdo->prepare('SELECT id, active FROM meal_users WHERE email = :email');
            $stmt->execute([':email' => $email]);
            $user = $stmt->fetch();
            if ($user && (int)$user['active']) {
                Auth::createPasswordToken($pdo, (int)$user['id'], 'RESET');
                Audit::log($pdo, 'USER', (int)$user['id'], 'RESET_REQUESTED', null);
                // No Estagio 2 o envio automatico sera processado via meal_notification_outbox (Resend).
            }
        }

        // Resposta generica para evitar enumeracao de contas
        return ResponseHelper::json($response, [
            'message' => 'Se o e-mail estiver ativo na liderança, um link de redefinição será encaminhado pela Secretaria.',
        ], 200);
    }

    public function acceptToken(Request $request, Response $response): Response
    {
        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $rawToken = trim((string)($body['token'] ?? ''));
        $newPassword = (string)($body['password'] ?? '');

        if ($rawToken === '' || strlen($newPassword) < 10) {
            return ResponseHelper::error($response, 'Token obrigatório e senha com no mínimo 10 caracteres.', 422);
        }

        $pdo = Database::get();
        $tokenHash = hash('sha256', $rawToken);
        $nowUtc = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d H:i:s');

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'SELECT id, user_id, expires_at, used_at FROM meal_password_tokens WHERE token_hash = :hash FOR UPDATE'
            );
            $stmt->execute([':hash' => $tokenHash]);
            $row = $stmt->fetch();

            if (!$row) {
                $pdo->rollBack();
                return ResponseHelper::error($response, 'Token inválido.', 400);
            }
            if ($row['used_at'] !== null || (string)$row['expires_at'] <= $nowUtc) {
                $pdo->rollBack();
                return ResponseHelper::error($response, 'Token expirado ou já utilizado.', 410);
            }

            $consume = $pdo->prepare(
                'UPDATE meal_password_tokens SET used_at = :now WHERE id = :id AND used_at IS NULL'
            );
            $consume->execute([':now' => $nowUtc, ':id' => $row['id']]);
            if ($consume->rowCount() !== 1) {
                $pdo->rollBack();
                return ResponseHelper::error($response, 'Token já utilizado.', 410);
            }

            $updUser = $pdo->prepare('UPDATE meal_users SET password_hash = :ph WHERE id = :uid');
            $updUser->execute([
                ':ph' => Auth::hashPassword($newPassword),
                ':uid' => $row['user_id'],
            ]);

            Auth::revokeUserSessions($pdo, (int)$row['user_id']);
            Audit::log($pdo, 'USER', (int)$row['user_id'], 'PASSWORD_SET_VIA_TOKEN', (int)$row['user_id']);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return ResponseHelper::json($response, ['ok' => true], 200);
    }
}
