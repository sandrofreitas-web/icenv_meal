<?php
declare(strict_types=1);

namespace IcenvMeal\Middleware;

use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface as RequestHandler;
use Slim\Psr7\Response as SlimResponse;

final class CsrfMiddleware implements MiddlewareInterface
{
    private const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];
    private const PRE_AUTH_PATHS = [
        '/api/auth/login',
        '/api/auth/request-reset',
        '/api/auth/accept-token',
    ];
    private const PUBLIC_POST_PATHS = [
        '/api/public/messages',
    ];

    public function process(Request $request, RequestHandler $handler): Response
    {
        $method = strtoupper($request->getMethod());
        if (in_array($method, self::SAFE_METHODS, true)) {
            return $handler->handle($request);
        }

        $path = $request->getUri()->getPath();
        // Formulario publico de contato/oracao do site oficial (protegido por honeypot + rate-limit)
        if ($method === 'POST' && in_array($path, self::PUBLIC_POST_PATHS, true)) {
            return $handler->handle($request);
        }
        $appOrigin = rtrim($_ENV['APP_ORIGIN'] ?? 'https://meal.icenvsp.com.br', '/');
        $origin = $request->getHeaderLine('Origin');
        if ($origin === '') {
            $referer = $request->getHeaderLine('Referer');
            if ($referer !== '') {
                $parts = parse_url($referer);
                if (isset($parts['scheme'], $parts['host'])) {
                    $port = isset($parts['port']) ? ':' . $parts['port'] : '';
                    $origin = $parts['scheme'] . '://' . $parts['host'] . $port;
                }
            }
        }

        $allowedOrigins = [$appOrigin];
        if (($_ENV['APP_ENV'] ?? 'production') !== 'production') {
            $allowedOrigins[] = 'http://localhost:5173';
            $allowedOrigins[] = 'http://127.0.0.1:5173';
        }

        if (!Auth::isOriginAllowed($origin, $allowedOrigins)) {
            return ResponseHelper::error(new SlimResponse(), 'Origem não autorizada.', 403);
        }

        $headerToken = $request->getHeaderLine('X-CSRF-Token');
        if ($headerToken === '') {
            return ResponseHelper::error(new SlimResponse(), 'Token CSRF ausente.', 403);
        }

        if (in_array($path, self::PRE_AUTH_PATHS, true)) {
            $cookieToken = (string)($_COOKIE[Auth::PRE_CSRF_COOKIE] ?? '');
            if ($cookieToken === '' || !hash_equals($cookieToken, $headerToken)) {
                return ResponseHelper::error(new SlimResponse(), 'Token CSRF inválido.', 403);
            }
            return $handler->handle($request);
        }

        $session = Auth::currentSession(Database::get());
        if ($session === null) {
            return ResponseHelper::error(new SlimResponse(), 'Sessão não autenticada.', 401);
        }
        if (!hash_equals((string)$session['csrf_token'], $headerToken)) {
            return ResponseHelper::error(new SlimResponse(), 'Token CSRF inválido.', 403);
        }

        return $handler->handle($request->withAttribute('session', $session));
    }
}
