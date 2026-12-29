<?php
declare(strict_types=1);

// Script CLI-ONLY para criar o primeiro administrador SECRETARIA em banco vazio.
// Uso: php scripts/bootstrap_admin.php "Nome Completo" "email@exemplo.com" "SenhaForte>=10"

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit("Execucao permitida apenas via CLI.\n");
}

use Dotenv\Dotenv;
use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;

$backendRoot = dirname(__DIR__);
require $backendRoot . '/vendor/autoload.php';
if (is_file($backendRoot . '/.env')) {
    Dotenv::createImmutable($backendRoot)->safeLoad();
}

$name = trim((string)($argv[1] ?? ''));
$email = strtolower(trim((string)($argv[2] ?? '')));
$password = (string)($argv[3] ?? '');
$role = strtoupper(trim((string)($argv[4] ?? 'SECRETARIA')));

if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 10) {
    fwrite(STDERR, "Uso: php scripts/bootstrap_admin.php \"Nome\" \"email@dominio\" \"SenhaMin10\" [SECRETARIA|PRESBITERIO]\n");
    exit(1);
}
if (!in_array($role, ['SECRETARIA', 'PRESBITERIO'], true)) {
    fwrite(STDERR, "Papel invalido para bootstrap (use SECRETARIA ou PRESBITERIO).\n");
    exit(1);
}

$pdo = Database::get();
$exists = $pdo->prepare('SELECT id FROM meal_users WHERE email = :email');
$exists->execute([':email' => $email]);
if ($exists->fetch()) {
    fwrite(STDOUT, "Usuario ja existe: {$email} (nenhuma alteracao feita).\n");
    exit(0);
}

$stmt = $pdo->prepare(
    'INSERT INTO meal_users (name, email, password_hash, role, active, mandate_end)
     VALUES (:name, :email, :ph, :role, 1, :mend)'
);
$stmt->execute([
    ':name' => $name,
    ':email' => $email,
    ':ph' => Auth::hashPassword($password),
    ':role' => $role,
    ':mend' => '2027-12-31',
]);

fwrite(STDOUT, "OK: administrador inicial criado ({$email} | {$role}).\n");
