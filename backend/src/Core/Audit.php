<?php
declare(strict_types=1);

namespace IcenvMeal\Core;

use PDO;

final class Audit
{
    /**
     * Grava registro append-only em meal_audit_log.
     * NUNCA incluir senhas, tokens ou texto integral de atas PRESBITERIO_ONLY em $summary.
     *
     * @param array<string, mixed> $summary
     */
    public static function log(
        PDO $pdo,
        string $entityType,
        int $entityId,
        string $action,
        ?int $actorUserId,
        array $summary = []
    ): void {
        $blockedKeys = ['password', 'password_hash', 'token', 'csrf_token', 'body_markdown'];
        $clean = [];
        foreach ($summary as $k => $v) {
            if (!in_array(strtolower((string)$k), $blockedKeys, true)) {
                $clean[$k] = $v;
            }
        }

        $stmt = $pdo->prepare(
            'INSERT INTO meal_audit_log (entity_type, entity_id, action, actor_user_id, diff_summary_json)
             VALUES (:entity_type, :entity_id, :action, :actor_user_id, :diff)'
        );
        $stmt->execute([
            ':entity_type' => $entityType,
            ':entity_id' => $entityId,
            ':action' => $action,
            ':actor_user_id' => $actorUserId,
            ':diff' => $clean ? json_encode($clean, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : null,
        ]);
    }
}
