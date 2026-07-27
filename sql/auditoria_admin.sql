CREATE TABLE IF NOT EXISTS auditoria_admin (
  id INT AUTO_INCREMENT PRIMARY KEY,
  administrador_id INT NOT NULL,
  usuario_alvo_id INT NOT NULL,
  acao VARCHAR(100) NOT NULL,
  dados_anteriores JSON NULL,
  dados_novos JSON NULL,
  ip_origem VARCHAR(45) NULL,
  user_agent VARCHAR(255) NULL,
  criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_auditoria_admin_administrador
  ON auditoria_admin (administrador_id);

CREATE INDEX idx_auditoria_admin_usuario_alvo
  ON auditoria_admin (usuario_alvo_id);
