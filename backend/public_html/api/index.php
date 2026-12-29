<?php
declare(strict_types=1);

use Dotenv\Dotenv;
use IcenvMeal\Controllers\ActionItemsController;
use IcenvMeal\Controllers\AuthController;
use IcenvMeal\Controllers\DocumentsController;
use IcenvMeal\Controllers\EventsController;
use IcenvMeal\Controllers\KbController;
use IcenvMeal\Controllers\MinutesController;
use IcenvMeal\Controllers\PublicController;
use IcenvMeal\Controllers\UsersController;
use IcenvMeal\Middleware\CorsMiddleware;
use IcenvMeal\Middleware\CsrfMiddleware;
use IcenvMeal\Middleware\SecurityHeadersMiddleware;
use Slim\Factory\AppFactory;

// Em producao na Hostinger:
// - Subpasta (public_html/meal/api/index.php) -> ../../../meal_backend
// - Dominio proprio (public_html/api/index.php) -> ../../meal_backend
// - Ambiente local Docker -> ../../backend
$backendCandidates = [
    dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'meal_backend',
    dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'meal_backend',
    dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'backend',
];
$backendRoot = $backendCandidates[2];
foreach ($backendCandidates as $candidate) {
    if (is_dir($candidate)) {
        $backendRoot = $candidate;
        break;
    }
}

require $backendRoot . DIRECTORY_SEPARATOR . 'vendor' . DIRECTORY_SEPARATOR . 'autoload.php';

if (is_file($backendRoot . DIRECTORY_SEPARATOR . '.env')) {
    Dotenv::createImmutable($backendRoot)->safeLoad();
}

$app = AppFactory::create();
$app->addBodyParsingMiddleware();
$app->addRoutingMiddleware();
$app->add(new CsrfMiddleware());
$app->add(new CorsMiddleware());
$app->add(new SecurityHeadersMiddleware());

$displayErrors = ($_ENV['APP_ENV'] ?? 'production') !== 'production';
$app->addErrorMiddleware($displayErrors, true, true);

// Rotas publicas
$app->get('/api/health', [PublicController::class, 'health']);
$app->get('/api/public/events', [PublicController::class, 'publicEvents']);
$app->options('/api/public/events', static fn($req, $res) => $res->withStatus(204));

// Autenticacao
$app->get('/api/auth/csrf', [AuthController::class, 'csrf']);
$app->post('/api/auth/login', [AuthController::class, 'login']);
$app->post('/api/auth/logout', [AuthController::class, 'logout']);
$app->get('/api/auth/me', [AuthController::class, 'me']);
$app->post('/api/auth/request-reset', [AuthController::class, 'requestReset']);
$app->post('/api/auth/accept-token', [AuthController::class, 'acceptToken']);

// Lideranca (bienio)
$app->get('/api/users', [UsersController::class, 'list']);
$app->post('/api/users/invite', [UsersController::class, 'invite']);
$app->patch('/api/users/{id:[0-9]+}', [UsersController::class, 'update']);

// Agenda unificada (eventos publicos e internos)
$app->get('/api/events', [EventsController::class, 'list']);
$app->post('/api/events', [EventsController::class, 'create']);
$app->patch('/api/events/{id:[0-9]+}', [EventsController::class, 'update']);
$app->delete('/api/events/{id:[0-9]+}', [EventsController::class, 'cancel']);

// Atas e deliberacoes (incl. 4o RTD)
$app->get('/api/minutes/templates', [MinutesController::class, 'templates']);
$app->get('/api/minutes', [MinutesController::class, 'list']);
$app->get('/api/minutes/{id:[0-9]+}', [MinutesController::class, 'get']);
$app->post('/api/minutes', [MinutesController::class, 'create']);
$app->patch('/api/minutes/{id:[0-9]+}', [MinutesController::class, 'update']);
$app->post('/api/minutes/{id:[0-9]+}/approve', [MinutesController::class, 'approve']);
$app->post('/api/minutes/{id:[0-9]+}/register-rtd', [MinutesController::class, 'registerRtd']);
$app->get('/api/minutes/{id:[0-9]+}/export', [MinutesController::class, 'export']);

// Pendencias unificadas
$app->get('/api/action-items', [ActionItemsController::class, 'list']);
$app->post('/api/action-items', [ActionItemsController::class, 'create']);
$app->patch('/api/action-items/{id:[0-9]+}', [ActionItemsController::class, 'update']);

// Documentos privados (fora de public_html)
$app->get('/api/documents/{id:[0-9]+}/download', [DocumentsController::class, 'download']);

// Acervo institucional (somente leitura; fonte unica no main_vault)
$app->get('/api/kb/articles', [KbController::class, 'listArticles']);
$app->get('/api/kb/articles/{slug:[a-z0-9-]+}', [KbController::class, 'getArticle']);
$app->get('/api/kb/contacts', [KbController::class, 'listContacts']);

$app->run();
