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
use Psr\Http\Message\UploadedFileInterface;

final class MinutesController
{
    public function templates(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        if (Auth::currentSession($pdo) === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }
        $rows = $pdo->query('SELECT template_key, meeting_type, title, body_markdown FROM meal_minute_templates ORDER BY template_key')->fetchAll();
        return ResponseHelper::json($response, ['templates' => $rows], 200);
    }

    public function list(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $canSeePresbiterio = Auth::hasRole($session, ['ADMIN', 'PRESBITERIO', 'SECRETARIA']);
        $sql = 'SELECT id, meeting_type, access_scope, meeting_date, title, quorum_count, quorum_met, status, approved_at, rtd_protocol, rtd_registered_at, rtd_document_id, amends_minute_id, version, updated_at
                FROM meal_minutes';
        if (!$canSeePresbiterio) {
            $sql .= " WHERE access_scope = 'MEAL_ALL'";
        }
        $sql .= ' ORDER BY meeting_date DESC, id DESC LIMIT 200';

        $rows = $pdo->query($sql)->fetchAll();
        return ResponseHelper::json($response, ['minutes' => $rows], 200);
    }

    public function get(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $id = (int)($args['id'] ?? 0);
        $stmt = $pdo->prepare('SELECT * FROM meal_minutes WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();
        if (!$row) {
            return ResponseHelper::error($response, 'Ata não encontrada.', 404);
        }

        if ((string)$row['access_scope'] === 'PRESBITERIO_ONLY' && !Auth::hasRole($session, ['ADMIN', 'PRESBITERIO', 'SECRETARIA'])) {
            return ResponseHelper::error($response, 'Acesso restrito ao Presbitério.', 403);
        }

        $row['attendees'] = $row['attendees_json'] ? json_decode((string)$row['attendees_json'], true) : [];
        unset($row['attendees_json']);

        $actStmt = $pdo->prepare(
            'SELECT id, title, owner_user_id, owner_label, due_date, status FROM meal_action_items WHERE minute_id = :mid ORDER BY id ASC'
        );
        $actStmt->execute([':mid' => $id]);
        $row['action_items'] = $actStmt->fetchAll();

        return ResponseHelper::json($response, ['minute' => $row], 200);
    }

    public function create(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        $body = ResponseHelper::readJsonBody((string)$request->getBody());

        $scope = strtoupper(trim((string)($body['access_scope'] ?? 'MEAL_ALL')));
        if (!in_array($scope, ['MEAL_ALL', 'PRESBITERIO_ONLY'], true)) {
            return ResponseHelper::error($response, 'Escopo inválido.', 422);
        }

        $isSecretaria = Auth::hasRole($session, ['ADMIN', 'SECRETARIA']);
        $isPresbiterio = Auth::hasRole($session, ['PRESBITERIO']);
        if (!$isSecretaria && !($isPresbiterio && $scope === 'PRESBITERIO_ONLY')) {
            return ResponseHelper::error($response, 'Sem permissão para lavrar esta ata.', 403);
        }

        $type = strtoupper(trim((string)($body['meeting_type'] ?? 'MEAL_ORDINARIA')));
        if (!in_array($type, ['MEAL_ORDINARIA', 'MEAL_EXTRAORDINARIA', 'ASSEMBLEIA_GERAL'], true)) {
            return ResponseHelper::error($response, 'Tipo de reunião inválido.', 422);
        }

        $title = trim((string)($body['title'] ?? ''));
        $meetingDate = trim((string)($body['meeting_date'] ?? ''));
        $bodyMd = (string)($body['body_markdown'] ?? '');
        if ($title === '' || $meetingDate === '') {
            return ResponseHelper::error($response, 'Título e data da reunião são obrigatórios.', 422);
        }

        $attendeesJson = isset($body['attendees']) && is_array($body['attendees'])
            ? json_encode(array_values($body['attendees']), JSON_UNESCAPED_UNICODE)
            : null;

        $stmt = $pdo->prepare(
            "INSERT INTO meal_minutes
             (meeting_type, access_scope, meeting_date, title, attendees_json, quorum_count, quorum_met, body_markdown, status, amends_minute_id, version, created_by, updated_by)
             VALUES
             (:type, :scope, :mdate, :title, :att, :qc, :qm, :body, 'RASCUNHO', :amends, 1, :uid, :uid2)"
        );
        $stmt->execute([
            ':type' => $type,
            ':scope' => $scope,
            ':mdate' => $meetingDate,
            ':title' => $title,
            ':att' => $attendeesJson,
            ':qc' => isset($body['quorum_count']) ? (int)$body['quorum_count'] : null,
            ':qm' => isset($body['quorum_met']) ? ((bool)$body['quorum_met'] ? 1 : 0) : null,
            ':body' => $bodyMd,
            ':amends' => isset($body['amends_minute_id']) && $body['amends_minute_id'] ? (int)$body['amends_minute_id'] : null,
            ':uid' => (int)$session['id'],
            ':uid2' => (int)$session['id'],
        ]);
        $id = (int)$pdo->lastInsertId();
        Audit::log($pdo, 'MINUTE', $id, 'CREATED', (int)$session['id'], ['meeting_type' => $type, 'access_scope' => $scope]);

        return ResponseHelper::json($response, ['id' => $id, 'version' => 1], 201);
    }

    public function update(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        $id = (int)($args['id'] ?? 0);

        $stmt = $pdo->prepare('SELECT * FROM meal_minutes WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            return ResponseHelper::error($response, 'Ata não encontrada.', 404);
        }

        $isSecretaria = Auth::hasRole($session, ['ADMIN', 'SECRETARIA']);
        $isPresbiterio = Auth::hasRole($session, ['PRESBITERIO']);
        if (!$isSecretaria && !($isPresbiterio && (string)$existing['access_scope'] === 'PRESBITERIO_ONLY')) {
            return ResponseHelper::error($response, 'Sem permissão para editar esta ata.', 403);
        }

        if ((string)$existing['status'] !== 'RASCUNHO') {
            return ResponseHelper::error($response, 'Ata aprovada ou registrada não pode ser editada. Crie uma Ata de Retificação.', 409);
        }

        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        if (!isset($body['version']) || (int)$body['version'] !== (int)$existing['version']) {
            return ResponseHelper::error($response, 'Conflito de versão: esta ata foi atualizada por outra pessoa. Recarregue antes de salvar.', 409);
        }

        $attendeesJson = array_key_exists('attendees', $body) && is_array($body['attendees'])
            ? json_encode(array_values($body['attendees']), JSON_UNESCAPED_UNICODE)
            : $existing['attendees_json'];

        $upd = $pdo->prepare(
            "UPDATE meal_minutes
             SET title = :title, meeting_date = :mdate, attendees_json = :att,
                 quorum_count = :qc, quorum_met = :qm, body_markdown = :body,
                 version = version + 1, updated_by = :uid
             WHERE id = :id AND status = 'RASCUNHO' AND version = :ver"
        );
        $upd->execute([
            ':title' => isset($body['title']) ? trim((string)$body['title']) : (string)$existing['title'],
            ':mdate' => isset($body['meeting_date']) ? trim((string)$body['meeting_date']) : (string)$existing['meeting_date'],
            ':att' => $attendeesJson,
            ':qc' => array_key_exists('quorum_count', $body) ? ($body['quorum_count'] !== null ? (int)$body['quorum_count'] : null) : $existing['quorum_count'],
            ':qm' => array_key_exists('quorum_met', $body) ? ($body['quorum_met'] !== null ? ((bool)$body['quorum_met'] ? 1 : 0) : null) : $existing['quorum_met'],
            ':body' => array_key_exists('body_markdown', $body) ? (string)$body['body_markdown'] : (string)$existing['body_markdown'],
            ':uid' => (int)$session['id'],
            ':id' => $id,
            ':ver' => (int)$existing['version'],
        ]);
        if ($upd->rowCount() !== 1) {
            return ResponseHelper::error($response, 'Conflito de edição concorrente.', 409);
        }

        Audit::log($pdo, 'MINUTE', $id, 'UPDATED', (int)$session['id'], ['version' => (int)$existing['version'] + 1]);
        return ResponseHelper::json($response, ['ok' => true, 'version' => (int)$existing['version'] + 1], 200);
    }

    public function approve(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        $id = (int)($args['id'] ?? 0);
        $body = ResponseHelper::readJsonBody((string)$request->getBody());

        $stmt = $pdo->prepare('SELECT id, access_scope, status, version FROM meal_minutes WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            return ResponseHelper::error($response, 'Ata não encontrada.', 404);
        }

        $isSecretaria = Auth::hasRole($session, ['ADMIN', 'SECRETARIA']);
        $isPresbiterio = Auth::hasRole($session, ['PRESBITERIO']);
        if (!$isSecretaria && !($isPresbiterio && (string)$existing['access_scope'] === 'PRESBITERIO_ONLY')) {
            return ResponseHelper::error($response, 'Sem permissão para aprovar esta ata.', 403);
        }

        if ((string)$existing['status'] !== 'RASCUNHO') {
            return ResponseHelper::error($response, 'Esta ata já está aprovada/travada.', 409);
        }
        if (isset($body['version']) && (int)$body['version'] !== (int)$existing['version']) {
            return ResponseHelper::error($response, 'Conflito de versão: recarregue a ata antes de aprovar.', 409);
        }

        $now = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d H:i:s');
        $upd = $pdo->prepare(
            "UPDATE meal_minutes
             SET status = 'APROVADA_TRAVADA', approved_by = :uid, approved_at = :now, version = version + 1, updated_by = :uid2
             WHERE id = :id AND status = 'RASCUNHO'"
        );
        $upd->execute([':uid' => (int)$session['id'], ':uid2' => (int)$session['id'], ':now' => $now, ':id' => $id]);
        Audit::log($pdo, 'MINUTE', $id, 'APPROVED_LOCKED', (int)$session['id']);

        return ResponseHelper::json($response, ['ok' => true, 'status' => 'APROVADA_TRAVADA'], 200);
    }

    public function registerRtd(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        if (!Auth::hasRole($session, ['ADMIN', 'SECRETARIA'])) {
            return ResponseHelper::error($response, 'Apenas a Secretaria pode anexar o registro do 4º RTD.', 403);
        }

        $id = (int)($args['id'] ?? 0);
        $stmt = $pdo->prepare('SELECT id, status FROM meal_minutes WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            return ResponseHelper::error($response, 'Ata não encontrada.', 404);
        }
        if ((string)$existing['status'] !== 'APROVADA_TRAVADA') {
            return ResponseHelper::error($response, 'A ata precisa estar aprovada e travada antes do registro no 4º RTD.', 409);
        }

        $parsed = (array)$request->getParsedBody();
        $protocol = trim((string)($parsed['rtd_protocol'] ?? ''));
        $registeredAt = trim((string)($parsed['rtd_registered_at'] ?? gmdate('Y-m-d')));
        if ($protocol === '') {
            return ResponseHelper::error($response, 'Informe o número do protocolo do 4º RTD.', 422);
        }

        $files = $request->getUploadedFiles();
        /** @var UploadedFileInterface|null $pdf */
        $pdf = $files['file'] ?? null;
        if (!$pdf || $pdf->getError() !== UPLOAD_ERR_OK) {
            return ResponseHelper::error($response, 'Envie o arquivo PDF registrado em cartório.', 422);
        }

        $maxBytes = (int)($_ENV['MAX_UPLOAD_BYTES'] ?? 10485760);
        $size = (int)$pdf->getSize();
        if ($size <= 0 || $size > $maxBytes) {
            return ResponseHelper::error($response, 'O PDF deve ter entre 1 byte e 10 MB.', 422);
        }

        $tmpPath = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'meal_up_' . bin2hex(random_bytes(8));
        $pdf->moveTo($tmpPath);

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mime = (string)$finfo->file($tmpPath);
        $header = (string)file_get_contents($tmpPath, false, null, 0, 5);

        if ($mime !== 'application/pdf' || $header !== '%PDF-') {
            @unlink($tmpPath);
            return ResponseHelper::error($response, 'Arquivo inválido: envie um PDF legítimo.', 422);
        }

        $sha256 = (string)hash_file('sha256', $tmpPath);
        $storageDir = rtrim((string)($_ENV['PRIVATE_STORAGE_PATH'] ?? ''), '/\\');
        if ($storageDir === '' || !is_dir($storageDir)) {
            @unlink($tmpPath);
            return ResponseHelper::error($response, 'Diretório de armazenamento privado indisponível.', 500);
        }

        $uuidName = bin2hex(random_bytes(16)) . '.pdf';
        $destPath = $storageDir . DIRECTORY_SEPARATOR . $uuidName;
        if (!rename($tmpPath, $destPath)) {
            copy($tmpPath, $destPath);
            @unlink($tmpPath);
        }
        @chmod($destPath, 0640);

        $origName = preg_replace('/[^a-zA-Z0-9._ -]/', '_', (string)$pdf->getClientFilename()) ?: 'ata_4rtd.pdf';

        $pdo->beginTransaction();
        try {
            $insDoc = $pdo->prepare(
                "INSERT INTO meal_documents (minute_id, storage_rel_path, original_name, mime_type, size_bytes, sha256, category, uploaded_by)
                 VALUES (:mid, :path, :orig, 'application/pdf', :size, :sha, 'ATA_4RTD', :uid)"
            );
            $insDoc->execute([
                ':mid' => $id,
                ':path' => $uuidName,
                ':orig' => $origName,
                ':size' => $size,
                ':sha' => $sha256,
                ':uid' => (int)$session['id'],
            ]);
            $docId = (int)$pdo->lastInsertId();

            $upd = $pdo->prepare(
                "UPDATE meal_minutes
                 SET status = 'REGISTRADA_4RTD', rtd_protocol = :proto, rtd_registered_at = :reg, rtd_document_id = :doc,
                     version = version + 1, updated_by = :uid
                 WHERE id = :id"
            );
            $upd->execute([
                ':proto' => $protocol,
                ':reg' => $registeredAt,
                ':doc' => $docId,
                ':uid' => (int)$session['id'],
                ':id' => $id,
            ]);
            Audit::log($pdo, 'MINUTE', $id, 'REGISTERED_4RTD', (int)$session['id'], ['rtd_protocol' => $protocol, 'document_id' => $docId]);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            @unlink($destPath);
            throw $e;
        }

        return ResponseHelper::json($response, ['ok' => true, 'status' => 'REGISTRADA_4RTD', 'document_id' => $docId], 200);
    }

    public function uploadInstitutional(Request $request, Response $response): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        if (!Auth::hasRole($session, ['ADMIN', 'SECRETARIA'])) {
            return ResponseHelper::error($response, 'Apenas Administração ou Secretaria podem importar PDF institucional.', 403);
        }

        $parsed = (array)$request->getParsedBody();
        $title = trim((string)($parsed['title'] ?? ''));
        $meetingDate = trim((string)($parsed['meeting_date'] ?? ''));
        $type = strtoupper(trim((string)($parsed['meeting_type'] ?? 'ASSEMBLEIA_GERAL')));
        $scope = strtoupper(trim((string)($parsed['access_scope'] ?? 'MEAL_ALL')));
        $protocol = trim((string)($parsed['rtd_protocol'] ?? ''));
        $registeredAt = trim((string)($parsed['rtd_registered_at'] ?? ''));
        $notes = trim((string)($parsed['body_markdown'] ?? ''));

        if ($title === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $meetingDate)) {
            return ResponseHelper::error($response, 'Informe o título e uma data válida (AAAA-MM-DD).', 422);
        }
        if (!in_array($type, ['MEAL_ORDINARIA', 'MEAL_EXTRAORDINARIA', 'ASSEMBLEIA_GERAL'], true)) {
            return ResponseHelper::error($response, 'Tipo de documento inválido.', 422);
        }
        if (!in_array($scope, ['MEAL_ALL', 'PRESBITERIO_ONLY'], true)) {
            return ResponseHelper::error($response, 'Visibilidade inválida.', 422);
        }
        if ($registeredAt !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $registeredAt)) {
            return ResponseHelper::error($response, 'Data de registro inválida.', 422);
        }

        $files = $request->getUploadedFiles();
        /** @var UploadedFileInterface|null $pdf */
        $pdf = $files['file'] ?? null;
        if (!$pdf || $pdf->getError() !== UPLOAD_ERR_OK) {
            return ResponseHelper::error($response, 'Selecione um arquivo PDF válido.', 422);
        }

        $maxBytes = (int)($_ENV['MAX_UPLOAD_BYTES'] ?? 10485760);
        $size = (int)$pdf->getSize();
        if ($size <= 0 || $size > $maxBytes) {
            return ResponseHelper::error($response, 'O PDF deve ter no máximo 10 MB.', 422);
        }

        $tmpPath = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'meal_inst_' . bin2hex(random_bytes(8));
        $pdf->moveTo($tmpPath);

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $mime = (string)$finfo->file($tmpPath);
        $header = (string)file_get_contents($tmpPath, false, null, 0, 5);
        if ($mime !== 'application/pdf' || $header !== '%PDF-') {
            @unlink($tmpPath);
            return ResponseHelper::error($response, 'Arquivo inválido: envie um PDF legítimo.', 422);
        }

        $sha256 = (string)hash_file('sha256', $tmpPath);
        $storageDir = rtrim((string)($_ENV['PRIVATE_STORAGE_PATH'] ?? ''), '/\\');
        if ($storageDir === '' || !is_dir($storageDir)) {
            @unlink($tmpPath);
            return ResponseHelper::error($response, 'Diretório de armazenamento privado indisponível.', 500);
        }

        $uuidName = bin2hex(random_bytes(16)) . '.pdf';
        $destPath = $storageDir . DIRECTORY_SEPARATOR . $uuidName;
        if (!rename($tmpPath, $destPath)) {
            copy($tmpPath, $destPath);
            @unlink($tmpPath);
        }
        @chmod($destPath, 0640);

        $origName = preg_replace('/[^a-zA-Z0-9._ -]/', '_', (string)$pdf->getClientFilename()) ?: 'documento_institucional.pdf';
        $now = (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d H:i:s');
        $effectiveBody = $notes !== '' ? $notes : ('Documento institucional importado em PDF (' . $origName . ').');

        $pdo->beginTransaction();
        try {
            $insMin = $pdo->prepare(
                "INSERT INTO meal_minutes
                 (meeting_type, access_scope, meeting_date, title, attendees_json, body_markdown, status,
                  approved_by, approved_at, rtd_protocol, rtd_registered_at, version, created_by, updated_by)
                 VALUES
                 (:type, :scope, :mdate, :title, '[]', :body, 'REGISTRADA_4RTD',
                  :uid, :now, :proto, :reg, 1, :uid2, :uid3)"
            );
            $insMin->execute([
                ':type' => $type,
                ':scope' => $scope,
                ':mdate' => $meetingDate,
                ':title' => $title,
                ':body' => $effectiveBody,
                ':uid' => (int)$session['id'],
                ':now' => $now,
                ':proto' => $protocol !== '' ? $protocol : null,
                ':reg' => $registeredAt !== '' ? $registeredAt : null,
                ':uid2' => (int)$session['id'],
                ':uid3' => (int)$session['id'],
            ]);
            $minuteId = (int)$pdo->lastInsertId();

            $insDoc = $pdo->prepare(
                "INSERT INTO meal_documents (minute_id, storage_rel_path, original_name, mime_type, size_bytes, sha256, category, uploaded_by)
                 VALUES (:mid, :path, :orig, 'application/pdf', :size, :sha, 'ATA_4RTD', :uid)"
            );
            $insDoc->execute([
                ':mid' => $minuteId,
                ':path' => $uuidName,
                ':orig' => $origName,
                ':size' => $size,
                ':sha' => $sha256,
                ':uid' => (int)$session['id'],
            ]);
            $docId = (int)$pdo->lastInsertId();

            $pdo->prepare('UPDATE meal_minutes SET rtd_document_id = :doc WHERE id = :id')
                ->execute([':doc' => $docId, ':id' => $minuteId]);

            Audit::log($pdo, 'MINUTE', $minuteId, 'UPLOADED_INSTITUTIONAL_PDF', (int)$session['id'], [
                'document_id' => $docId,
                'rtd_protocol' => $protocol !== '' ? $protocol : null,
            ]);
            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            @unlink($destPath);
            throw $e;
        }

        return ResponseHelper::json($response, [
            'ok' => true,
            'id' => $minuteId,
            'document_id' => $docId,
        ], 201);
    }

    public function updateMetadata(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = $request->getAttribute('session') ?? Auth::currentSession($pdo);
        if (!Auth::hasRole($session, ['ADMIN', 'SECRETARIA'])) {
            return ResponseHelper::error($response, 'Apenas Administração ou Secretaria podem atualizar os metadados.', 403);
        }

        $id = (int)($args['id'] ?? 0);
        $stmt = $pdo->prepare('SELECT id, title, meeting_date, rtd_protocol, rtd_registered_at FROM meal_minutes WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $existing = $stmt->fetch();
        if (!$existing) {
            return ResponseHelper::error($response, 'Documento não encontrado.', 404);
        }

        $body = ResponseHelper::readJsonBody((string)$request->getBody());
        $title = isset($body['title']) ? trim((string)$body['title']) : (string)$existing['title'];
        $meetingDate = isset($body['meeting_date']) ? trim((string)$body['meeting_date']) : (string)$existing['meeting_date'];
        $protocol = array_key_exists('rtd_protocol', $body)
            ? (trim((string)$body['rtd_protocol']) !== '' ? trim((string)$body['rtd_protocol']) : null)
            : $existing['rtd_protocol'];
        $registeredAt = array_key_exists('rtd_registered_at', $body)
            ? (trim((string)$body['rtd_registered_at']) !== '' ? trim((string)$body['rtd_registered_at']) : null)
            : $existing['rtd_registered_at'];

        if ($title === '' || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $meetingDate)) {
            return ResponseHelper::error($response, 'Título e data válida (AAAA-MM-DD) são obrigatórios.', 422);
        }
        if ($registeredAt !== null && !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$registeredAt)) {
            return ResponseHelper::error($response, 'Data de registro inválida.', 422);
        }

        $pdo->prepare(
            'UPDATE meal_minutes
             SET title = :title, meeting_date = :mdate, rtd_protocol = :proto, rtd_registered_at = :reg,
                 version = version + 1, updated_by = :uid
             WHERE id = :id'
        )->execute([
            ':title' => $title,
            ':mdate' => $meetingDate,
            ':proto' => $protocol,
            ':reg' => $registeredAt,
            ':uid' => (int)$session['id'],
            ':id' => $id,
        ]);

        Audit::log($pdo, 'MINUTE', $id, 'METADATA_UPDATED', (int)$session['id'], [
            'rtd_protocol' => $protocol,
            'meeting_date' => $meetingDate,
        ]);

        return ResponseHelper::json($response, ['ok' => true], 200);
    }

    public function export(Request $request, Response $response, array $args): Response
    {
        $pdo = Database::get();
        $session = Auth::currentSession($pdo);
        if ($session === null) {
            return ResponseHelper::error($response, 'Não autenticado.', 401);
        }

        $id = (int)($args['id'] ?? 0);
        $stmt = $pdo->prepare('SELECT * FROM meal_minutes WHERE id = :id');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();
        if (!$row) {
            return ResponseHelper::error($response, 'Ata não encontrada.', 404);
        }
        if ((string)$row['access_scope'] === 'PRESBITERIO_ONLY' && !Auth::hasRole($session, ['ADMIN', 'PRESBITERIO', 'SECRETARIA'])) {
            return ResponseHelper::error($response, 'Acesso restrito ao Presbitério.', 403);
        }

        $esc = static fn(string $s): string => htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $attendees = $row['attendees_json'] ? json_decode((string)$row['attendees_json'], true) : [];
        $attHtml = is_array($attendees) ? implode(', ', array_map(static fn($a) => $esc((string)$a), $attendees)) : '';
        $bodyHtml = nl2br($esc((string)$row['body_markdown']));

        $html = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>' . $esc((string)$row['title']) . '</title>'
            . '<style>body{font-family:Georgia,serif;max-width:760px;margin:2rem auto;line-height:1.5;color:#111;padding:0 1rem}'
            . 'header{border-bottom:2px solid #222;padding-bottom:.75rem;margin-bottom:1.5rem}'
            . 'header h1{font-size:1.2rem;margin:0}header p{margin:.2rem 0;font-size:.85rem;color:#333}'
            . '.meta{font-size:.9rem;margin-bottom:1rem;background:#f7f7f7;padding:.75rem;border:1px solid #ddd}'
            . '@media print{body{margin:0;max-width:none}.no-print{display:none}}</style></head><body>'
            . '<div class="no-print" style="margin-bottom:1rem"><button onclick="window.print()">Imprimir / Salvar PDF</button></div>'
            . '<header><h1>Igreja Cristã Evangélica Nova Vida (ICENV)</h1>'
            . '<p>CNPJ: 48.222.723/0001-61 | Rua Luiz Antônio dos Santos, 54 – Santana – São Paulo/SP – CEP 02460-000</p></header>'
            . '<h2>' . $esc((string)$row['title']) . '</h2>'
            . '<div class="meta"><strong>Data:</strong> ' . $esc((string)$row['meeting_date'])
            . ' | <strong>Status:</strong> ' . $esc((string)$row['status'])
            . ($row['rtd_protocol'] ? ' | <strong>Protocolo 4º RTD:</strong> ' . $esc((string)$row['rtd_protocol']) : '')
            . ($attHtml !== '' ? '<br><strong>Presentes:</strong> ' . $attHtml : '')
            . '</div><div>' . $bodyHtml . '</div></body></html>';

        $response->getBody()->write($html);
        return $response->withStatus(200)->withHeader('Content-Type', 'text/html; charset=utf-8');
    }
}
