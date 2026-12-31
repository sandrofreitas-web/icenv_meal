<?php
declare(strict_types=1);

namespace IcenvMeal\Core;

use Psr\Http\Message\ResponseInterface as Response;

final class ResponseHelper
{
    public static function json(Response $response, mixed $payload, int $status = 200): Response
    {
        $encoded = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($encoded === false) {
            $encoded = '{"error":"Falha ao serializar resposta"}';
            $status = 500;
        }
        $response->getBody()->write($encoded);
        return $response
            ->withStatus($status)
            ->withHeader('Content-Type', 'application/json; charset=utf-8');
    }

    public static function error(Response $response, string $message, int $status = 400, array $extra = []): Response
    {
        return self::json($response, array_merge(['error' => $message], $extra), $status);
    }

    /**
     * @return array<string, mixed>
     */
    public static function readJsonBody(string $rawBody): array
    {
        if (str_starts_with($rawBody, "\xEF\xBB\xBF")) {
            $rawBody = substr($rawBody, 3);
        }
        if (trim($rawBody) === '') {
            return [];
        }
        $decoded = json_decode($rawBody, true);
        return is_array($decoded) ? $decoded : [];
    }
}
