-- Porta Certa - mensalidades de aluguel
-- Execute este script no banco selecionado no phpMyAdmin.
-- Ele nao apaga pagamentos e nao altera valores ja aprovados.

START TRANSACTION;

-- Diagnostico: se retornar linhas, revise antes de criar o indice UNIQUE.
SELECT
  contrato_id,
  referencia_mes,
  COUNT(*) AS total,
  GROUP_CONCAT(id ORDER BY id) AS pagamentos
FROM pagamentos
WHERE contrato_id IS NOT NULL
  AND referencia_mes IS NOT NULL
  AND TRIM(referencia_mes) <> ''
GROUP BY contrato_id, referencia_mes
HAVING COUNT(*) > 1;

-- Diagnostico: pagamentos antigos ainda sem campos mensais preenchidos.
SELECT
  pg.id,
  pg.contrato_id,
  pg.referencia_mes,
  pg.numero_parcela,
  pg.vencimento,
  pg.tipo_pagamento,
  pg.status,
  c.data_inicio,
  c.data_fim
FROM pagamentos pg
INNER JOIN contratos c
  ON c.id = pg.contrato_id
WHERE pg.contrato_id IS NOT NULL
  AND (
    pg.referencia_mes IS NULL
    OR TRIM(pg.referencia_mes) = ''
    OR pg.numero_parcela IS NULL
    OR pg.numero_parcela < 1
    OR pg.vencimento IS NULL
    OR pg.tipo_pagamento IS NULL
    OR TRIM(pg.tipo_pagamento) = ''
  )
ORDER BY pg.contrato_id, pg.id;

-- Preenche numero da parcela ausente com base no mes do vencimento/criacao.
UPDATE pagamentos pg
INNER JOIN contratos c
  ON c.id = pg.contrato_id
SET pg.numero_parcela = GREATEST(
  1,
  TIMESTAMPDIFF(
    MONTH,
    STR_TO_DATE(CONCAT(DATE_FORMAT(c.data_inicio, '%Y-%m'), '-01'), '%Y-%m-%d'),
    STR_TO_DATE(
      CONCAT(DATE_FORMAT(COALESCE(pg.vencimento, pg.criado_em, c.data_inicio), '%Y-%m'), '-01'),
      '%Y-%m-%d'
    )
  ) + 1
)
WHERE pg.contrato_id IS NOT NULL
  AND c.data_inicio IS NOT NULL
  AND (pg.numero_parcela IS NULL OR pg.numero_parcela < 1);

-- Preenche vencimento ausente respeitando o ultimo dia valido do mes.
UPDATE pagamentos pg
INNER JOIN contratos c
  ON c.id = pg.contrato_id
SET pg.vencimento = DATE_ADD(
  DATE_ADD(
    STR_TO_DATE(CONCAT(DATE_FORMAT(c.data_inicio, '%Y-%m'), '-01'), '%Y-%m-%d'),
    INTERVAL GREATEST(COALESCE(pg.numero_parcela, 1) - 1, 0) MONTH
  ),
  INTERVAL LEAST(
    DAY(c.data_inicio),
    DAY(
      LAST_DAY(
        DATE_ADD(
          STR_TO_DATE(CONCAT(DATE_FORMAT(c.data_inicio, '%Y-%m'), '-01'), '%Y-%m-%d'),
          INTERVAL GREATEST(COALESCE(pg.numero_parcela, 1) - 1, 0) MONTH
        )
      )
    )
  ) - 1 DAY
)
WHERE pg.contrato_id IS NOT NULL
  AND c.data_inicio IS NOT NULL
  AND pg.vencimento IS NULL;

-- Preenche referencia YYYY-MM ausente a partir do vencimento.
UPDATE pagamentos pg
SET pg.referencia_mes = DATE_FORMAT(pg.vencimento, '%Y-%m')
WHERE pg.contrato_id IS NOT NULL
  AND pg.vencimento IS NOT NULL
  AND (pg.referencia_mes IS NULL OR TRIM(pg.referencia_mes) = '');

-- Preenche tipo de pagamento ausente sem mexer nos valores.
UPDATE pagamentos
SET tipo_pagamento = CASE
  WHEN COALESCE(valor_comissao, 0) > 0 THEN 'primeiro_pagamento_comissao'
  ELSE 'pagamento_aluguel'
END
WHERE tipo_pagamento IS NULL
   OR TRIM(tipo_pagamento) = '';

COMMIT;

-- Confirme novamente se existem duplicidades antes do UNIQUE.
SELECT
  contrato_id,
  referencia_mes,
  COUNT(*) AS total,
  GROUP_CONCAT(id ORDER BY id) AS pagamentos
FROM pagamentos
WHERE contrato_id IS NOT NULL
  AND referencia_mes IS NOT NULL
  AND TRIM(referencia_mes) <> ''
GROUP BY contrato_id, referencia_mes
HAVING COUNT(*) > 1;

SET @duplicidades_pagamentos_mensais = (
  SELECT COUNT(*)
  FROM (
    SELECT contrato_id, referencia_mes
    FROM pagamentos
    WHERE contrato_id IS NOT NULL
      AND referencia_mes IS NOT NULL
      AND TRIM(referencia_mes) <> ''
    GROUP BY contrato_id, referencia_mes
    HAVING COUNT(*) > 1
  ) duplicadas
);

SET @add_uk_pagamentos_contrato_referencia = (
  SELECT IF(
    @duplicidades_pagamentos_mensais = 0 AND COUNT(*) = 0,
    'ALTER TABLE pagamentos ADD UNIQUE KEY uk_pagamentos_contrato_referencia (contrato_id, referencia_mes)',
    'SELECT ''UNIQUE uk_pagamentos_contrato_referencia nao adicionada: ja existe ou ha duplicidades.'' AS aviso'
  )
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'pagamentos'
    AND INDEX_NAME = 'uk_pagamentos_contrato_referencia'
);
PREPARE stmt FROM @add_uk_pagamentos_contrato_referencia;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_idx_pagamentos_status = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE pagamentos ADD INDEX idx_pagamentos_status (status)',
    'SELECT 1'
  )
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'pagamentos'
    AND INDEX_NAME = 'idx_pagamentos_status'
);
PREPARE stmt FROM @add_idx_pagamentos_status;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_idx_pagamentos_vencimento = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE pagamentos ADD INDEX idx_pagamentos_vencimento (vencimento)',
    'SELECT 1'
  )
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'pagamentos'
    AND INDEX_NAME = 'idx_pagamentos_vencimento'
);
PREPARE stmt FROM @add_idx_pagamentos_vencimento;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_idx_pagamentos_locatario = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE pagamentos ADD INDEX idx_pagamentos_locatario (locatario_id)',
    'SELECT 1'
  )
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'pagamentos'
    AND INDEX_NAME = 'idx_pagamentos_locatario'
);
PREPARE stmt FROM @add_idx_pagamentos_locatario;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_idx_pagamentos_proprietario = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE pagamentos ADD INDEX idx_pagamentos_proprietario (proprietario_id)',
    'SELECT 1'
  )
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'pagamentos'
    AND INDEX_NAME = 'idx_pagamentos_proprietario'
);
PREPARE stmt FROM @add_idx_pagamentos_proprietario;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
