CREATE TABLE IF NOT EXISTS avaliacoes_proprietarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  proprietario_id INT NOT NULL,
  avaliador_usuario_id INT NOT NULL,
  imovel_id INT NOT NULL,
  nota TINYINT NOT NULL,
  comentario VARCHAR(1000) NULL,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
  atualizado_em DATETIME NULL,
  CONSTRAINT fk_avaliacao_proprietario
    FOREIGN KEY (proprietario_id)
    REFERENCES proprietarios(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_avaliacao_usuario
    FOREIGN KEY (avaliador_usuario_id)
    REFERENCES usuarios(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_avaliacao_imovel
    FOREIGN KEY (imovel_id)
    REFERENCES imoveis(id)
    ON DELETE CASCADE,
  UNIQUE KEY uq_avaliacao_usuario_proprietario_imovel
    (avaliador_usuario_id, proprietario_id, imovel_id),
  INDEX idx_avaliacoes_proprietario (proprietario_id),
  INDEX idx_avaliacoes_usuario (avaliador_usuario_id)
) ENGINE=InnoDB;
