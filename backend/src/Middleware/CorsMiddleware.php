<?php
declare(strict_types=1);

namespace IcenvMeal\Middleware;

use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface as RequestHandler;
use Slim\Psr7\Response as SlimResponse;

final class CorsMiddleware implements MiddlewareInterface
{
    public function process(Request $request, RequestHandler $handler): Response
    {
        $path = $request->getUri()->getPath();
        $origin = rtrim($request->getHeaderLine('Origin'), '/');
        $isPublicApi = str_starts_with($path, '/api/public/');

        if (!$isPublicApi) {
            return $handler->handle($request);
        }

        $allowedOrigin = $this->matchAllowedOrigin($origin);
        $methods = $path === '/api/public/messages' ? 'POST, OPTIONS' : 'GET, OPTIONS';

        if ($request->getMethod() === 'OPTIONS') {
            $res = new SlimResponse(204);
            if ($allowedOrigin !== null) {
                $res = $res
                    ->withHeader('Access-Control-Allow-Origin', $allowedOrigin)
                    ->withHeader('Access-Control-Allow-Methods', $methods)
                    ->withHeader('Access-Control-Allow-Headers', 'Content-Type')
                    ->withHeader('Access-Control-Allow-Credentials', 'false')
                    ->withHeader('Access-Control-Max-Age', '600')
                    ->withHeader('Vary', 'Origin');
            }
            return $res;
        }

        $response = $handler->handle($request);

        if ($allowedOrigin !== null) {
            $response = $response
                ->withHeader('Access-Control-Allow-Origin', $allowedOrigin)
                ->withHeader('Access-Control-Allow-Credentials', 'false')
                ->withHeader('Vary', 'Origin');
        }

        return $response;
    }

    private function matchAllowedOrigin(string $origin): ?string
    {
        if ($origin === '') {
            return null;
        }

        $publicSite = rtrim($_ENV['PUBLIC_SITE_ORIGIN'] ?? 'https://icenvsp.com.br', '/');
        $allowed = [
            $publicSite,
            'https://icenvsp.com.br',
            'https://www.icenvsp.com.br',
        ];

        if (($_ENV['APP_ENV'] ?? 'production') !== 'production') {
            $allowed[] = 'http://localhost:3000';
            $allowed[] = 'http://127.0.0.1:3000';
            $allowed[] = 'http://localhost:3070';
            $allowed[] = 'http://127.0.0.1:3070';
            $allowed[] = 'http://localhost:5173';
            $allowed[] = 'http://127.0.0.1:5173';
        }

        $allowed = array_unique(array_map(static fn(string $o): string => rtrim($o, '/'), $allowed));
        return in_array($origin, $allowed, true) ? $origin : null;
    }
}
