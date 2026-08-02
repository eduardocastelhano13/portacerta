SET @add_aceitou_termos = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN aceitou_termos TINYINT(1) NOT NULL DEFAULT 0',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'aceitou_termos'
);
PREPARE stmt FROM @add_aceitou_termos;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_data_aceite = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN data_aceite DATETIME NULL',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'data_aceite'
);
PREPARE stmt FROM @add_data_aceite;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_ip_aceite = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN ip_aceite VARCHAR(45) NULL',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'ip_aceite'
);
PREPARE stmt FROM @add_ip_aceite;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_versao_termos = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN versao_termos VARCHAR(20) NULL',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'versao_termos'
);
PREPARE stmt FROM @add_versao_termos;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_user_agent_aceite = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN user_agent_aceite VARCHAR(255) NULL',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'user_agent_aceite'
);
PREPARE stmt FROM @add_user_agent_aceite;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_aceitou_marketing = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN aceitou_marketing TINYINT(1) NOT NULL DEFAULT 0',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'aceitou_marketing'
);
PREPARE stmt FROM @add_aceitou_marketing;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_data_aceite_marketing = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN data_aceite_marketing DATETIME NULL',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'data_aceite_marketing'
);
PREPARE stmt FROM @add_data_aceite_marketing;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_conta_excluida = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN conta_excluida TINYINT(1) NOT NULL DEFAULT 0',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'conta_excluida'
);
PREPARE stmt FROM @add_conta_excluida;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @add_data_exclusao = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuarios ADD COLUMN data_exclusao DATETIME NULL',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuarios'
    AND COLUMN_NAME = 'data_exclusao'
);
PREPARE stmt FROM @add_data_exclusao;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS logs_privacidade (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NULL,
  acao VARCHAR(80) NOT NULL,
  ip VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  data DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_logs_privacidade_usuario (usuario_id),
  INDEX idx_logs_privacidade_acao (acao),
  INDEX idx_logs_privacidade_data (data),
  CONSTRAINT fk_logs_privacidade_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS usuario_configuracoes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT NOT NULL UNIQUE,
  notificacoes TINYINT(1) NOT NULL DEFAULT 1,
  whatsapp TINYINT(1) NOT NULL DEFAULT 0,
  email TINYINT(1) NOT NULL DEFAULT 1,
  autenticacao_duas_etapas TINYINT(1) NOT NULL DEFAULT 0,
  criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_usuario_configuracoes_usuario
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
    ON DELETE CASCADE
) ENGINE=InnoDB;

SET @add_marketing_config = (
  SELECT IF(
    COUNT(*) = 0,
    'ALTER TABLE usuario_configuracoes ADD COLUMN marketing TINYINT(1) NOT NULL DEFAULT 0',
    'SELECT 1'
  )
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'usuario_configuracoes'
    AND COLUMN_NAME = 'marketing'
);
PREPARE stmt FROM @add_marketing_config;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS sistema_configuracoes (
  id INT PRIMARY KEY DEFAULT 1,
  mp_public_key VARCHAR(255) NULL,
  mp_access_token TEXT NULL,
  mp_ambiente VARCHAR(20) NOT NULL DEFAULT 'production',
  mp_webhook VARCHAR(500) NULL,
  notificacoes TINYINT(1) NOT NULL DEFAULT 1,
  email TINYINT(1) NOT NULL DEFAULT 1,
  whatsapp TINYINT(1) NOT NULL DEFAULT 0,
  push TINYINT(1) NOT NULL DEFAULT 1,
  resumo_semanal TINYINT(1) NOT NULL DEFAULT 1,
  autenticacao_duas_etapas TINYINT(1) NOT NULL DEFAULT 0,
  atualizado_por INT NULL,
  atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

INSERT IGNORE INTO sistema_configuracoes (id)
VALUES (1);
