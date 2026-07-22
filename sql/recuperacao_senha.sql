SET @add_reset_token = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN reset_token VARCHAR(64) NULL',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'reset_token'
);

PREPARE stmt FROM @add_reset_token;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_reset_token_expires = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN reset_token_expires DATETIME NULL',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'reset_token_expires'
);

PREPARE stmt FROM @add_reset_token_expires;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_reset_token_index = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD INDEX idx_usuarios_reset_token (reset_token)',
    'SELECT 1'
  )
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND INDEX_NAME = 'idx_usuarios_reset_token'
);

PREPARE stmt FROM @add_reset_token_index;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
