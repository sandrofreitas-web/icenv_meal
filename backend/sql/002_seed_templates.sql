-- ICENV MEAL — Seed de modelos de ata (Estagio 1)

INSERT INTO meal_minute_templates (template_key, meeting_type, title, body_markdown)
VALUES
(
    'MEAL_ORDINARIA',
    'MEAL_ORDINARIA',
    'Modelo — Reunião da Mesa Administrativa Local (MEAL)',
    CONCAT(
        '## 1. Abertura\n',
        '- Data e horário de início:\n',
        '- Local:\n',
        '- Oração inicial:\n\n',
        '## 2. Leitura e Aprovação da Ata Anterior\n',
        '- Sem ressalvas / Ressalvas registradas:\n\n',
        '## 3. Pauta e Deliberações\n',
        '- Assunto 1:\n',
        '- Assunto 2:\n\n',
        '## 4. Prestação de Contas (Resumo Consolidado)\n',
        '- Conferência do resumo consolidado apresentado pela Tesouraria (sem exposição nominal de contribuintes).\n\n',
        '## 5. Encerramento\n',
        '- Oração final e horário de término:\n'
    )
),
(
    'ASSEMBLEIA_GERAL',
    'ASSEMBLEIA_GERAL',
    'Modelo — Assembleia Geral (Registro 4º RTD)',
    CONCAT(
        '# ATA DE ASSEMBLEIA GERAL\n\n',
        '**Igreja Cristã Evangélica Nova Vida (ICENV)**\n',
        'CNPJ: 48.222.723/0001-61\n',
        'Endereço: Rua Luiz Antônio dos Santos, 54 – Santana / Santa Terezinha – São Paulo/SP – CEP 02460-000\n\n',
        '## 1. Convocação e Quórum\n',
        '- Natureza: Ordinária / Extraordinária\n',
        '- Data e horário:\n',
        '- Total de membros presentes e verificação de quórum estatutário:\n\n',
        '## 2. Ordem do Dia e Deliberações\n',
        '- Item 1:\n',
        '- Item 2:\n\n',
        '## 3. Encerramento e Assinaturas\n',
        'Nada mais havendo a tratar, encerrou-se a sessão e lavrou-se a presente ata para assinatura e registro no 4º Oficial de Registro de Títulos e Documentos da Comarca de São Paulo.\n\n',
        '- Presidente:\n',
        '- 1ª Secretária:\n'
    )
)
ON DUPLICATE KEY UPDATE
    title = VALUES(title),
    body_markdown = VALUES(body_markdown);
