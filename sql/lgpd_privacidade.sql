ALTER TABLE usuarios
  ADD COLUMN aceitou_termos TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN data_aceite DATETIME NULL,
  ADD COLUMN ip_aceite VARCHAR(45) NULL,
  ADD COLUMN versao_termos VARCHAR(20) NULL,
  ADD COLUMN user_agent_aceite VARCHAR(255) NULL,
  ADD COLUMN aceitou_marketing TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN data_aceite_marketing DATETIME NULL,
  ADD COLUMN conta_excluida TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN data_exclusao DATETIME NULL;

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

ALTER TABLE usuario_configuracoes
  ADD COLUMN marketing TINYINT(1) NOT NULL DEFAULT 0;
