<?php
declare(strict_types=1);

namespace IcenvMeal\Core;

use DateTimeImmutable;
use DateTimeZone;
use PDO;

final class Auth
{
    public const SESSION_COOKIE = 'icenv_meal_sid';
    public const PRE_CSRF_COOKIE = 'icenv_meal_pre_csrf';
    public const IDLE_TTL_SECONDS = 43200;     // 12 horas
    public const ABSOLUTE_TTL_SECONDS = 604800; // 7 dias
    public const INVITE_TTL_SECONDS = 259200;   // 72 horas
    public const RESET_TTL_SECONDS = 3600;      // 1 hora
    public const MAX_FAILED_LOGINS = 5;
    public const LOCKOUT_SECONDS = 900;         // 15 minutos

    public static function hashPassword(string $plain): string
    {
        $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT;
        return password_hash($plain, $algo);
    }

    public static function verifyPassword(string $plain, string $hash): bool
    {
        return password_verify($plain, $hash);
    }

    public static function isHttps(): bool
    {
        if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') {
            return true;
        }
        return ($_ENV['APP_ENV'] ?? 'production') === 'production';
    }

    public static function setCookie(string $name, string $value, int $expiresUnix, bool $httpOnly = true): void
    {
        setcookie($name, $value, [
            'expires' => $expiresUnix,
            'path' => '/',
            'secure' => self::isHttps(),
            'httponly' => $httpOnly,
            'samesite' => 'Lax',
        ]);
    }

    public static function clearCookie(string $name): void
    {
        setcookie($name, '', [
            'expires' => time() - 3600,
            'path' => '/',
            'secure' => self::isHttps(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    }

    public static function emailKey(string $email): string
    {
        return hash('sha256', strtolower(trim($email)));
    }

    public static function clientIp(): string
    {
        return substr((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45);
    }

    public static function isLockedOut(PDO $pdo, string $email, string $ip): bool
    {
        $stmt = $pdo->prepare(
            'SELECT locked_until FROM meal_login_attempts WHERE email_key = :k AND ip_addr = :ip'
        );
        $stmt->execute([':k' => self::emailKey($email), ':ip' => $ip]);
        $row = $stmt->fetch();
        if (!$row || !$row['locked_until']) {
            return false;
        }
        $lockedUntil = new DateTimeImmutable((string)$row['locked_until'], new DateTimeZone('UTC'));
        return $lockedUntil > new DateTimeImmutable('now', new DateTimeZone('UTC'));
    }

    public static function registerFailedLogin(PDO $pdo, string $email, string $ip): void
    {
        $key = self::emailKey($email);
        $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));

        $stmt = $pdo->prepare(
            'SELECT id, failed_count FROM meal_login_attempts WHERE email_key = :k AND ip_addr = :ip'
        );
        $stmt->execute([':k' => $key, ':ip' => $ip]);
        $row = $stmt->fetch();

        if (!$row) {
            $ins = $pdo->prepare(
                'INSERT INTO meal_login_attempts (email_key, ip_addr, failed_count, locked_until)
                 VALUES (:k, :ip, 1, NULL)'
            );
            $ins->execute([':k' => $key, ':ip' => $ip]);
            return;
        }

        $count = (int)$row['failed_count'] + 1;
        $lockedUntil = null;
        if ($count >= self::MAX_FAILED_LOGINS) {
            $lockedUntil = $now->modify('+' . self::LOCKOUT_SECONDS . ' seconds')->format('Y-m-d H:i:s');
            $count = 0;
        }

        $upd = $pdo->prepare(
            'UPDATE meal_login_attempts SET failed_count = :c, locked_until = :l WHERE id = :id'
        );
        $upd->execute([':c' => $count, ':l' => $lockedUntil, ':id' => $row['id']]);
    }

    public static function clearFailedLogins(PDO $pdo, string $email, string $ip): void
    {
        $stmt = $pdo->prepare('DELETE FROM meal_login_attempts WHERE email_key = :k AND ip_addr = :ip');
        $stmt->execute([':k' => self::emailKey($email), ':ip' => $ip]);
    }

    /**
     * @return array{raw_token: string, csrf_token: string}
     */
    public static function createSession(PDO $pdo, int $userId): array
    {
        $rawToken = bin2hex(random_bytes(32));
        $sessionId = hash('sha256', $rawToken);
        $csrfToken = bin2hex(random_bytes(32));

        $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
        $expires = $now->modify('+' . self::ABSOLUTE_TTL_SECONDS . ' seconds');

        $stmt = $pdo->prepare(
            'INSERT INTO meal_sessions (id, user_id, csrf_token, last_seen_at, expires_at)
             VALUES (:id, :uid, :csrf, :seen, :exp)'
        );
        $stmt->execute([
            ':id' => $sessionId,
            ':uid' => $userId,
            ':csrf' => $csrfToken,
            ':seen' => $now->format('Y-m-d H:i:s'),
            ':exp' => $expires->format('Y-m-d H:i:s'),
        ]);

        self::setCookie(self::SESSION_COOKIE, $rawToken, $expires->getTimestamp(), true);
        return ['raw_token' => $rawToken, 'csrf_token' => $csrfToken];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function currentSession(PDO $pdo): ?array
    {
        $raw = (string)($_COOKIE[self::SESSION_COOKIE] ?? '');
        if ($raw === '' || strlen($raw) < 32) {
            return null;
        }
        $sessionId = hash('sha256', $raw);
        $stmt = $pdo->prepare(
            'SELECT s.id AS session_id, s.csrf_token, s.last_seen_at, s.expires_at,
                    u.id, u.name, u.email, u.role, u.active, u.mandate_end
             FROM meal_sessions s
             INNER JOIN meal_users u ON u.id = s.user_id
             WHERE s.id = :id AND u.active = 1'
        );
        $stmt->execute([':id' => $sessionId]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }

        $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
        $expires = new DateTimeImmutable((string)$row['expires_at'], new DateTimeZone('UTC'));
        $lastSeen = new DateTimeImmutable((string)$row['last_seen_at'], new DateTimeZone('UTC'));
        if ($expires <= $now || ($now->getTimestamp() - $lastSeen->getTimestamp()) > self::IDLE_TTL_SECONDS) {
            $del = $pdo->prepare('DELETE FROM meal_sessions WHERE id = :id');
            $del->execute([':id' => $sessionId]);
            return null;
        }

        $upd = $pdo->prepare('UPDATE meal_sessions SET last_seen_at = :seen WHERE id = :id');
        $upd->execute([':seen' => $now->format('Y-m-d H:i:s'), ':id' => $sessionId]);

        return $row;
    }

    public static function destroyCurrentSession(PDO $pdo): void
    {
        $raw = (string)($_COOKIE[self::SESSION_COOKIE] ?? '');
        if ($raw !== '') {
            $stmt = $pdo->prepare('DELETE FROM meal_sessions WHERE id = :id');
            $stmt->execute([':id' => hash('sha256', $raw)]);
        }
        self::clearCookie(self::SESSION_COOKIE);
    }

    public static function revokeUserSessions(PDO $pdo, int $userId): void
    {
        $stmt = $pdo->prepare('DELETE FROM meal_sessions WHERE user_id = :uid');
        $stmt->execute([':uid' => $userId]);
    }

    /**
     * @param array<string, mixed>|null $session
     * @param list<string> $allowedRoles
     */
    public static function hasRole(?array $session, array $allowedRoles): bool
    {
        if ($session === null) {
            return false;
        }
        return in_array((string)$session['role'], $allowedRoles, true);
    }

    public static function createPasswordToken(PDO $pdo, int $userId, string $purpose): string
    {
        $raw = bin2hex(random_bytes(32));
        $hash = hash('sha256', $raw);
        $ttl = $purpose === 'INVITE' ? self::INVITE_TTL_SECONDS : self::RESET_TTL_SECONDS;
        $expires = (new DateTimeImmutable('now', new DateTimeZone('UTC')))
            ->modify('+' . $ttl . ' seconds')
            ->format('Y-m-d H:i:s');

        $stmt = $pdo->prepare(
            'INSERT INTO meal_password_tokens (user_id, token_hash, purpose, expires_at)
             VALUES (:uid, :hash, :purpose, :exp)'
        );
        $stmt->execute([
            ':uid' => $userId,
            ':hash' => $hash,
            ':purpose' => $purpose,
            ':exp' => $expires,
        ]);

        return $raw;
    }

    public static function isOriginAllowed(string $origin, array $allowed): bool
    {
        if ($origin === '') {
            return true;
        }
        return in_array(rtrim($origin, '/'), array_map(static fn($o) => rtrim($o, '/'), $allowed), true);
    }
}
