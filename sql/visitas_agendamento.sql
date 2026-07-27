SET @add_telefone_visita = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE visitas ADD COLUMN telefone VARCHAR(30) NULL AFTER horario',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'visitas'
    AND COLUMN_NAME = 'telefone'
);

PREPARE stmt FROM @add_telefone_visita;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_quantidade_visita = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE visitas ADD COLUMN quantidade_pessoas INT NOT NULL DEFAULT 1 AFTER telefone',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'visitas'
    AND COLUMN_NAME = 'quantidade_pessoas'
);

PREPARE stmt FROM @add_quantidade_visita;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_criado_por_admin_visita = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE visitas ADD COLUMN criado_por_admin_id INT NULL AFTER criado_por',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'visitas'
    AND COLUMN_NAME = 'criado_por_admin_id'
);

PREPARE stmt FROM @add_criado_por_admin_visita;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_idx_visitas_agenda = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE visitas ADD INDEX idx_visitas_agenda (id_imovel, data_visita, horario, status)',
    'SELECT 1'
  )
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'visitas'
    AND INDEX_NAME = 'idx_visitas_agenda'
);

PREPARE stmt FROM @add_idx_visitas_agenda;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
