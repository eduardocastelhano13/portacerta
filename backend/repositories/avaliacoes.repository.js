const db = require("../config/database");

async function ensureAvaliacoesTable() {
  const sqlComForeignKeys = `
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
    ) ENGINE=InnoDB
  `;

  const sqlSemForeignKeys = `
    CREATE TABLE IF NOT EXISTS avaliacoes_proprietarios (
      id INT AUTO_INCREMENT PRIMARY KEY,
      proprietario_id INT NOT NULL,
      avaliador_usuario_id INT NOT NULL,
      imovel_id INT NOT NULL,
      nota TINYINT NOT NULL,
      comentario VARCHAR(1000) NULL,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
      atualizado_em DATETIME NULL,
      UNIQUE KEY uq_avaliacao_usuario_proprietario_imovel
        (avaliador_usuario_id, proprietario_id, imovel_id),
      INDEX idx_avaliacoes_proprietario (proprietario_id),
      INDEX idx_avaliacoes_usuario (avaliador_usuario_id),
      INDEX idx_avaliacoes_imovel (imovel_id)
    ) ENGINE=InnoDB
  `;

  try {
    await db.execute(sqlComForeignKeys);
  } catch (error) {
    if (
      error?.errno !== 1824 &&
      error?.errno !== 1215 &&
      error?.code !== "HY000"
    ) {
      throw error;
    }

    await db.execute(sqlSemForeignKeys);
  }
}

async function resumoPorProprietario(proprietarioId) {
  await ensureAvaliacoesTable();

  const [[row]] = await db.execute(
    `
    SELECT
      ROUND(AVG(nota), 1) AS media,
      COUNT(*) AS total
    FROM avaliacoes_proprietarios
    WHERE proprietario_id = ?
    `,
    [proprietarioId],
  );

  return {
    media: row?.media === null ?null : Number(row.media),
    total: Number(row?.total || 0),
  };
}

async function listarPorProprietario(proprietarioId) {
  await ensureAvaliacoesTable();

  const [rows] = await db.execute(
    `
    SELECT
      a.id,
      a.nota,
      a.comentario,
      a.criado_em,
      u.nome AS avaliador_nome
    FROM avaliacoes_proprietarios a
    INNER JOIN usuarios u
      ON u.id = a.avaliador_usuario_id
    WHERE a.proprietario_id = ?
    ORDER BY a.criado_em DESC, a.id DESC
    `,
    [proprietarioId],
  );

  return rows;
}

async function listarMinhas(usuarioId) {
  await ensureAvaliacoesTable();

  const [rows] = await db.execute(
    `
    SELECT
      a.id,
      a.proprietario_id,
      a.imovel_id,
      a.nota,
      a.comentario,
      a.criado_em,
      a.atualizado_em,
      up.nome AS proprietario_nome,
      i.titulo AS imovel_titulo
    FROM avaliacoes_proprietarios a
    INNER JOIN proprietarios p
      ON p.id = a.proprietario_id
    INNER JOIN usuarios up
      ON up.id = p.usuario_id
    LEFT JOIN imoveis i
      ON i.id = a.imovel_id
    WHERE a.avaliador_usuario_id = ?
    ORDER BY a.criado_em DESC, a.id DESC
    `,
    [usuarioId],
  );

  return rows;
}

async function buscarPorId(id) {
  await ensureAvaliacoesTable();

  const [rows] = await db.execute(
    `
    SELECT *
    FROM avaliacoes_proprietarios
    WHERE id = ?
    `,
    [id],
  );

  return rows[0];
}

async function buscarDuplicada({ proprietarioId, avaliadorUsuarioId, imovelId }) {
  await ensureAvaliacoesTable();

  const [rows] = await db.execute(
    `
    SELECT id
    FROM avaliacoes_proprietarios
    WHERE proprietario_id = ?
      AND avaliador_usuario_id = ?
      AND imovel_id = ?
    LIMIT 1
    `,
    [proprietarioId, avaliadorUsuarioId, imovelId],
  );

  return rows[0];
}

async function usuarioTemVinculo({ usuarioId, proprietarioId, imovelId }) {
  const [[visita]] = await db.execute(
    `
    SELECT v.id
    FROM visitas v
    INNER JOIN locatarios l
      ON l.id = v.id_locatario
    WHERE l.usuario_id = ?
      AND v.id_proprietario = ?
      AND v.id_imovel = ?
      AND UPPER(v.status) IN ('APROVADA', 'REALIZADA', 'VISITA_LIBERADA', 'CONCLUIDA')
    LIMIT 1
    `,
    [usuarioId, proprietarioId, imovelId],
  );

  if (visita) return true;

  const [[contrato]] = await db.execute(
    `
    SELECT c.id
    FROM contratos c
    INNER JOIN locatarios l
      ON l.id = c.id_locatario
    WHERE l.usuario_id = ?
      AND c.id_proprietario = ?
      AND c.id_imovel = ?
      AND UPPER(COALESCE(c.status, '')) NOT IN ('CANCELADO', 'CANCELADA', 'RECUSADO', 'RECUSADA')
    LIMIT 1
    `,
    [usuarioId, proprietarioId, imovelId],
  );

  return Boolean(contrato);
}

async function criar({ proprietarioId, avaliadorUsuarioId, imovelId, nota, comentario }) {
  await ensureAvaliacoesTable();

  const [resultado] = await db.execute(
    `
    INSERT INTO avaliacoes_proprietarios
      (proprietario_id, avaliador_usuario_id, imovel_id, nota, comentario)
    VALUES (?, ?, ?, ?, ?)
    `,
    [proprietarioId, avaliadorUsuarioId, imovelId, nota, comentario || null],
  );

  return buscarPorId(resultado.insertId);
}

async function atualizar(id, usuarioId, { nota, comentario }) {
  await ensureAvaliacoesTable();

  const [resultado] = await db.execute(
    `
    UPDATE avaliacoes_proprietarios
    SET nota = ?, comentario = ?, atualizado_em = NOW()
    WHERE id = ?
      AND avaliador_usuario_id = ?
    `,
    [nota, comentario || null, id, usuarioId],
  );

  return resultado.affectedRows > 0;
}

async function excluir(id, usuarioId) {
  await ensureAvaliacoesTable();

  const [resultado] = await db.execute(
    `
    DELETE FROM avaliacoes_proprietarios
    WHERE id = ?
      AND avaliador_usuario_id = ?
    `,
    [id, usuarioId],
  );

  return resultado.affectedRows > 0;
}

module.exports = {
  ensureAvaliacoesTable,
  resumoPorProprietario,
  listarPorProprietario,
  listarMinhas,
  buscarPorId,
  buscarDuplicada,
  usuarioTemVinculo,
  criar,
  atualizar,
  excluir,
};
