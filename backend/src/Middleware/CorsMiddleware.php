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
        $publicSite = rtrim($_ENV['PUBLIC_SITE_ORIGIN'] ?? 'https://icenvsp.com.br', '/');

        if ($path === '/api/public/events' && $request->getMethod() === 'OPTIONS') {
            $res = new SlimResponse(204);
            if ($origin === $publicSite) {
                $res = $res
                    ->withHeader('Access-Control-Allow-Origin', $publicSite)
                    ->withHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
                    ->withHeader('Access-Control-Allow-Credentials', 'false')
                    ->withHeader('Vary', 'Origin');
            }
            return $res;
        }

        $response = $handler->handle($request);

        if ($path === '/api/public/events' && $origin === $publicSite) {
            $response = $response
                ->withHeader('Access-Control-Allow-Origin', $publicSite)
                ->withHeader('Access-Control-Allow-Credentials', 'false')
                ->withHeader('Vary', 'Origin');
        }

        return $response;
    }
}
