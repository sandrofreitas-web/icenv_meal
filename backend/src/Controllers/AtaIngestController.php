<?php
declare(strict_types=1);

namespace IcenvMeal\Controllers;

use finfo;
use IcenvMeal\Core\Audit;
use IcenvMeal\Core\Auth;
use IcenvMeal\Core\Database;
use IcenvMeal\Core\ResponseHelper;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Message\UploadedFileInterface;
use Smalot\PdfParser\Parser;
use Throwable;

final class AtaIngestController
{
    private const ALLOWED_ROLES = ['ADMIN', 'SECRETARIA', 'PRESBITERIO'];
    private const MAX_BYTES = 10485760; // 10 MB

    private const MONTH_MAP = [
        'janeiro' => '01',
        'fevereiro' => '02',
        'marco' => '03',
        'março' => '03',
        'abril' => '04',
        'maio' => '05',
        'junho' => '06',
        'julho' => '07',
        'agosto' => '08',
        'setembro' => '09',
        'outubro' => '10',
        'novembro' => '11',
        'dezembro' => '12',
    ];

    public function parsePdf(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }
        if (!Auth::hasRole($session, self::ALLOWED_ROLES)) {
            return ResponseHelper::error($response, 'Acesso restrito ao Administrador, Secretaria ou Presbitério.', 403);
        }

        $files = $request->getUploadedFiles();
        $file = $files['file'] ?? null;
        if (!$file instanceof UploadedFileInterface || $file->getError() !== UPLOAD_ERR_OK) {
            return ResponseHelper::error($response, 'Envie um arquivo PDF válido no campo file.', 422);
        }

        $size = (int)$file->getSize();
        if ($size <= 0 || $size > self::MAX_BYTES) {
            return ResponseHelper::error($response, 'O arquivo PDF deve ter no máximo 10 MB.', 422);
        }

        $originalName = $this->sanitizeFilename((string)($file->getClientFilename() ?? 'ata.pdf'));
        $tmpPath = tempnam(sys_get_temp_dir(), 'icenv_ata_ephemeral_');
        if ($tmpPath === false) {
            return ResponseHelper::error($response, 'Falha interna ao preparar leitura temporária.', 500);
        }

        try {
            $file->moveTo($tmpPath);

            // Valida MIME real e assinatura %PDF-
            $finfo = new finfo(FILEINFO_MIME_TYPE);
            $mime = (string)$finfo->file($tmpPath);
            if (!in_array($mime, ['application/pdf', 'application/x-pdf'], true)) {
                return ResponseHelper::error($response, 'O arquivo enviado não é um PDF válido.', 422);
            }

            $header = (string)file_get_contents($tmpPath, false, null, 0, 5);
            if ($header !== '%PDF-') {
                return ResponseHelper::error($response, 'Assinatura PDF inválida.', 422);
            }

            $sha256 = (string)hash_file('sha256', $tmpPath);

            $parser = new Parser();
            $pdf = $parser->parseFile($tmpPath);
            $rawText = (string)$pdf->getText();
            $normalizedText = $this->normalizeText($rawText);

            if (mb_strlen($normalizedText) < 30) {
                Audit::log($pdo, 'ATA_INGEST', 0, 'PARSED_NO_TEXT', (int)$session['id'], [
                    'sha256' => $sha256,
                    'source_name' => $originalName,
                ]);
                return ResponseHelper::json($response, [
                    'has_text' => false,
                    'sha256' => $sha256,
                    'original_name' => $originalName,
                    'message' => 'Este PDF parece ser digitalizado (imagem) e não possui texto selecionável. Utilize um arquivo com texto ou copie o conteúdo manualmente.',
                    'meeting_date' => null,
                    'title' => $this->fallbackTitleFromFilename($originalName),
                    'text_preview' => '',
                    'candidates' => [],
                ], 200);
            }

            $users = $pdo->query('SELECT id, name FROM meal_users WHERE active = 1 ORDER BY name ASC')->fetchAll();
            $meetingDate = $this->extractMeetingDate($normalizedText);
            $title = $this->extractTitle($normalizedText, $originalName);
            $candidates = $this->extractCandidates($normalizedText, $users);

            Audit::log($pdo, 'ATA_INGEST', 0, 'PARSED', (int)$session['id'], [
                'sha256' => $sha256,
                'source_name' => $originalName,
                'candidates' => count($candidates),
            ]);

            return ResponseHelper::json($response, [
                'has_text' => true,
                'sha256' => $sha256,
                'original_name' => $originalName,
                'meeting_date' => $meetingDate,
                'title' => $title,
                'text_preview' => mb_substr($normalizedText, 0, 2000),
                'candidates' => $candidates,
            ], 200);
        } catch (Throwable $e) {
            return ResponseHelper::error($response, 'Não foi possível ler o texto deste PDF.', 422);
        } finally {
            // Garantia absoluta: o PDF nunca permanece em disco
            if (is_file($tmpPath)) {
                @unlink($tmpPath);
            }
        }
    }

    private function sanitizeFilename(string $name): string
    {
        $base = basename(str_replace('\\', '/', $name));
        $clean = preg_replace('/[^\w.\-À-ÿ ]/u', '', $base) ?? 'ata.pdf';
        return substr(trim($clean) ?: 'ata.pdf', 0, 120);
    }

    private function fallbackTitleFromFilename(string $filename): string
    {
        $stem = preg_replace('/\.pdf$/i', '', $filename) ?? $filename;
        $stem = str_replace(['_', '-'], ' ', $stem);
        $stem = preg_replace('/\s+/', ' ', $stem) ?? $stem;
        return substr(trim($stem) ?: 'Ata importada', 0, 140);
    }

    private function normalizeText(string $text): string
    {
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        $text = preg_replace('/[ \t]+/', ' ', $text) ?? $text;
        $text = preg_replace("/\n{3,}/", "\n\n", $text) ?? $text;
        return trim($text);
    }

    private function extractMeetingDate(string $text): ?string
    {
        // Formato DD/MM/AAAA
        if (preg_match('/\b(0?[1-9]|[12][0-9]|3[01])\/(0?[1-9]|1[0-2])\/(20[2-3][0-9])\b/', $text, $m)) {
            return sprintf('%s-%02d-%02d', $m[3], (int)$m[2], (int)$m[1]);
        }
        // Formato "12 de janeiro de 2027"
        if (preg_match('/\b(0?[1-9]|[12][0-9]|3[01])\s+de\s+([a-zç]+)\s+de\s+(20[2-3][0-9])\b/iu', $text, $m)) {
            $monthKey = mb_strtolower($m[2]);
            if (isset(self::MONTH_MAP[$monthKey])) {
                return sprintf('%s-%s-%02d', $m[3], self::MONTH_MAP[$monthKey], (int)$m[1]);
            }
        }
        return null;
    }

    private function extractTitle(string $text, string $originalName): string
    {
        $lines = explode("\n", $text);
        foreach (array_slice($lines, 0, 15) as $line) {
            $l = trim($line);
            if (mb_strlen($l) >= 6 && mb_strlen($l) <= 140 && preg_match('/\b(ata|reuni[aã]o|assembleia)\b/iu', $l)) {
                return $l;
            }
        }
        return $this->fallbackTitleFromFilename($originalName);
    }

    /**
     * @param array<int, array<string, mixed>> $users
     * @return array<int, array<string, mixed>>
     */
    private function extractCandidates(string $text, array $users): array
    {
        $lines = explode("\n", $text);
        $candidates = [];
        $seen = [];

        $actionPattern = '/\b(providenciar|verificar|encaminhar|elaborar|enviar|comprar|cotar|contratar|agendar|atualizar|solicitar|confirmar|acompanhar|regularizar|pagar|emitir|publicar|respons[aá]vel|prazo|ficou definido|deliberado|aprovado|definido|pendente)\b/iu';
        $bulletPattern = '/^(?:[-•*–—]|\d{1,2}[\.\)\-])\s+/u';
        $inProgressPattern = '/\b(em andamento|iniciad[oa]|aguardando|em an[aá]lise|cotando)\b/iu';

        foreach ($lines as $rawLine) {
            $line = trim($rawLine);
            if (mb_strlen($line) < 16) {
                continue;
            }

            $isBullet = (bool)preg_match($bulletPattern, $line);
            $hasActionKeyword = (bool)preg_match($actionPattern, $line);

            if (!$isBullet && !$hasActionKeyword) {
                continue;
            }

            $cleanTitle = trim((string)preg_replace($bulletPattern, '', $line));
            $cleanTitle = trim(preg_replace('/\s+/', ' ', $cleanTitle) ?? $cleanTitle);
            if (mb_strlen($cleanTitle) < 12) {
                continue;
            }

            $shortTitle = mb_substr($cleanTitle, 0, 240);
            $dedupKey = mb_strtolower($shortTitle);
            if (isset($seen[$dedupKey])) {
                continue;
            }
            $seen[$dedupKey] = true;

            $matchedUser = $this->matchOwner($cleanTitle, $users);
            $dueDate = $this->extractDueDate($cleanTitle);
            $status = preg_match($inProgressPattern, $cleanTitle) ? 'EM_ANDAMENTO' : 'ABERTA';

            $candidates[] = [
                'title' => $shortTitle,
                'owner_user_id' => $matchedUser !== null ? (int)$matchedUser['id'] : null,
                'owner_display' => $matchedUser !== null ? (string)$matchedUser['name'] : null,
                'due_date' => $dueDate,
                'status' => $status,
            ];

            if (count($candidates) >= 30) {
                break;
            }
        }

        return $candidates;
    }

    /**
     * @param array<int, array<string, mixed>> $users
     * @return array<string, mixed>|null
     */
    private function matchOwner(string $line, array $users): ?array
    {
        $lowerLine = mb_strtolower($line);
        // Primeiro tenta nome completo
        foreach ($users as $u) {
            $name = mb_strtolower(trim((string)$u['name']));
            if ($name !== '' && mb_strpos($lowerLine, $name) !== false) {
                return $u;
            }
        }
        // Depois tenta primeiro nome (se único e com >= 4 letras)
        $firstCounts = [];
        foreach ($users as $u) {
            $first = mb_strtolower(explode(' ', trim((string)$u['name']))[0] ?? '');
            if (mb_strlen($first) >= 4) {
                $firstCounts[$first] = ($firstCounts[$first] ?? 0) + 1;
            }
        }
        foreach ($users as $u) {
            $first = mb_strtolower(explode(' ', trim((string)$u['name']))[0] ?? '');
            if (mb_strlen($first) >= 4 && ($firstCounts[$first] ?? 0) === 1) {
                if (preg_match('/\b' . preg_quote($first, '/') . '\b/iu', $line)) {
                    return $u;
                }
            }
        }
        return null;
    }

    private function extractDueDate(string $line): ?string
    {
        if (preg_match('/\b(?:prazo|at[eé])\s*:?\s*(?:dia\s+)?(0?[1-9]|[12][0-9]|3[01])\/(0?[1-9]|1[0-2])(?:\/(20[2-3][0-9]))?\b/iu', $line, $m)) {
            $year = !empty($m[3]) ? $m[3] : date('Y');
            return sprintf('%s-%02d-%02d', $year, (int)$m[2], (int)$m[1]);
        }
        if (preg_match('/\b(0?[1-9]|[12][0-9]|3[01])\/(0?[1-9]|1[0-2])\/(20[2-3][0-9])\b/', $line, $m)) {
            return sprintf('%s-%02d-%02d', $m[3], (int)$m[2], (int)$m[1]);
        }
        return null;
    }
}
