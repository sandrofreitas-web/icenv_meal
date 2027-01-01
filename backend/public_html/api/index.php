<?php
declare(strict_types=1);

use Dotenv\Dotenv;
use IcenvMeal\Controllers\ActionItemsController;
use IcenvMeal\Controllers\AtaIngestController;
use IcenvMeal\Controllers\AuthController;
use IcenvMeal\Controllers\DashboardController;
use IcenvMeal\Controllers\DocumentsController;
use IcenvMeal\Controllers\EventsController;
use IcenvMeal\Controllers\KbController;
use IcenvMeal\Controllers\MinutesController;
use IcenvMeal\Controllers\PublicController;
use IcenvMeal\Controllers\SiteCmsController;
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

// Rotas publicas (consumidas pelo portal icenvsp.com.br)
$app->get('/api/health', [PublicController::class, 'health']);
$app->get('/api/public/events', [PublicController::class, 'publicEvents']);
$app->options('/api/public/events', static fn($req, $res) => $res->withStatus(204));
$app->get('/api/public/sermons', [PublicController::class, 'publicSermons']);
$app->options('/api/public/sermons', static fn($req, $res) => $res->withStatus(204));
$app->get('/api/public/schedules', [PublicController::class, 'publicSchedules']);
$app->options('/api/public/schedules', static fn($req, $res) => $res->withStatus(204));
$app->get('/api/public/carousel', [PublicController::class, 'publicCarousel']);
$app->options('/api/public/carousel', static fn($req, $res) => $res->withStatus(204));
$app->post('/api/public/messages', [PublicController::class, 'submitMessage']);
$app->options('/api/public/messages', static fn($req, $res) => $res->withStatus(204));

// Autenticacao
$app->get('/api/auth/csrf', [AuthController::class, 'csrf']);
$app->post('/api/auth/login', [AuthController::class, 'login']);
$app->post('/api/auth/logout', [AuthController::class, 'logout']);
$app->get('/api/auth/me', [AuthController::class, 'me']);
$app->post('/api/auth/request-reset', [AuthController::class, 'requestReset']);
$app->post('/api/auth/accept-token', [AuthController::class, 'acceptToken']);

// Painel inicial consolidado
$app->get('/api/dashboard', [DashboardController::class, 'summary']);

// Lideranca (bienio)
$app->get('/api/users', [UsersController::class, 'list']);
$app->post('/api/users/invite', [UsersController::class, 'invite']);
$app->patch('/api/users/{id:[0-9]+}', [UsersController::class, 'update']);
$app->post('/api/users/{id:[0-9]+}/reset-link', [UsersController::class, 'resetLink']);

// Agenda unificada (eventos publicos e internos)
$app->get('/api/events', [EventsController::class, 'list']);
$app->post('/api/events', [EventsController::class, 'create']);
$app->patch('/api/events/{id:[0-9]+}', [EventsController::class, 'update']);
$app->delete('/api/events/{id:[0-9]+}', [EventsController::class, 'cancel']);

// Atas e deliberacoes (incl. 4o RTD e PDF institucional)
$app->get('/api/minutes/templates', [MinutesController::class, 'templates']);
$app->get('/api/minutes', [MinutesController::class, 'list']);
$app->get('/api/minutes/{id:[0-9]+}', [MinutesController::class, 'get']);
$app->post('/api/minutes', [MinutesController::class, 'create']);
$app->post('/api/minutes/upload-institutional', [MinutesController::class, 'uploadInstitutional']);
$app->patch('/api/minutes/{id:[0-9]+}', [MinutesController::class, 'update']);
$app->patch('/api/minutes/{id:[0-9]+}/metadata', [MinutesController::class, 'updateMetadata']);
$app->post('/api/minutes/{id:[0-9]+}/approve', [MinutesController::class, 'approve']);
$app->post('/api/minutes/{id:[0-9]+}/register-rtd', [MinutesController::class, 'registerRtd']);
$app->get('/api/minutes/{id:[0-9]+}/export', [MinutesController::class, 'export']);

// Pendencias unificadas e ingestao efemera de ata PDF (sem persistir arquivo)
$app->get('/api/action-items', [ActionItemsController::class, 'list']);
$app->post('/api/action-items', [ActionItemsController::class, 'create']);
$app->post('/api/action-items/bulk', [ActionItemsController::class, 'bulkCreate']);
$app->patch('/api/action-items/{id:[0-9]+}', [ActionItemsController::class, 'update']);
$app->post('/api/meal/ingest-ata-pdf', [AtaIngestController::class, 'parsePdf']);

// Documentos privados (fora de public_html)
$app->get('/api/documents/{id:[0-9]+}/download', [DocumentsController::class, 'download']);

// Acervo institucional (navegacao em pastas + gestao por ADMIN e SECRETARIA)
$app->get('/api/kb/articles', [KbController::class, 'listArticles']);
$app->post('/api/kb/articles', [KbController::class, 'createArticle']);
$app->get('/api/kb/articles/{slug:[a-z0-9-]+}', [KbController::class, 'getArticle']);
$app->patch('/api/kb/articles/{slug:[a-z0-9-]+}', [KbController::class, 'updateArticle']);
$app->delete('/api/kb/articles/{slug:[a-z0-9-]+}', [KbController::class, 'deleteArticle']);
$app->get('/api/kb/contacts', [KbController::class, 'listContacts']);

// Gestao do Site Publico (SECRETARIA e PRESBITERIO)
$app->get('/api/site/sermons', [SiteCmsController::class, 'listSermons']);
$app->post('/api/site/sermons', [SiteCmsController::class, 'saveSermon']);
$app->put('/api/site/sermons/{id:[0-9]+}', [SiteCmsController::class, 'saveSermon']);
$app->delete('/api/site/sermons/{id:[0-9]+}', [SiteCmsController::class, 'deleteSermon']);

$app->get('/api/site/schedules', [SiteCmsController::class, 'listSchedules']);
$app->post('/api/site/schedules', [SiteCmsController::class, 'saveSchedule']);
$app->put('/api/site/schedules/{id:[0-9]+}', [SiteCmsController::class, 'saveSchedule']);
$app->delete('/api/site/schedules/{id:[0-9]+}', [SiteCmsController::class, 'deleteSchedule']);

$app->get('/api/site/carousel', [SiteCmsController::class, 'listCarousel']);
$app->post('/api/site/carousel', [SiteCmsController::class, 'saveCarousel']);
$app->put('/api/site/carousel/{id:[0-9]+}', [SiteCmsController::class, 'saveCarousel']);
$app->delete('/api/site/carousel/{id:[0-9]+}', [SiteCmsController::class, 'deleteCarousel']);

$app->get('/api/site/messages', [SiteCmsController::class, 'listMessages']);
$app->patch('/api/site/messages/{id:[0-9]+}', [SiteCmsController::class, 'updateMessage']);
$app->delete('/api/site/messages/{id:[0-9]+}', [SiteCmsController::class, 'deleteMessage']);

$app->post('/api/site/media', [SiteCmsController::class, 'uploadMedia']);

$app->run();
