const db = require("../config/database");

async function criar(usuarioId) {
  await db.execute(
    `
    INSERT INTO locatarios (usuario_id)
    VALUES (?)
    `,
    [usuarioId],
  );
}

async function listarTodos() {
  const [rows] = await db.execute(`
    SELECT
      l.id,
      l.usuario_id,
      u.nome,
      u.email,
      u.telefone,
      u.cpf,
      l.renda,
      l.score,
      l.avaliacao,
      l.status,
      l.criado_em
    FROM locatarios l
    INNER JOIN usuarios u
      ON u.id = l.usuario_id
    WHERE COALESCE(u.conta_excluida, 0) = 0
    ORDER BY u.nome
  `);

  return rows;
}

async function buscarPorId(id) {
  const [rows] = await db.execute(
    `
    SELECT
      l.id,
      l.usuario_id,
      u.nome,
      u.email,
      u.telefone,
      u.cpf,
      l.renda,
      l.score,
      l.avaliacao,
      l.status,
      l.criado_em
    FROM locatarios l
    INNER JOIN usuarios u
      ON u.id = l.usuario_id
    WHERE l.id = ?
      AND COALESCE(u.conta_excluida, 0) = 0
    `,
    [id],
  );

  return rows[0];
}

async function buscarPorUsuarioId(usuarioId) {
  const [rows] = await db.execute(
    `
    SELECT
      l.id,
      l.usuario_id
    FROM locatarios l
    INNER JOIN usuarios u
      ON u.id = l.usuario_id
    WHERE l.usuario_id = ?
      AND COALESCE(u.conta_excluida, 0) = 0
    `,
    [usuarioId],
  );

  return rows[0];
}

async function atualizar(id, dados) {
  await db.execute(
    `
    UPDATE usuarios u
    INNER JOIN locatarios l
      ON u.id = l.usuario_id
    SET
      u.nome = ?,
      u.email = ?,
      u.telefone = ?,
      u.cpf = ?,
      l.renda = ?,
      l.score = ?,
      l.avaliacao = ?,
      l.status = ?
    WHERE l.id = ?
    `,
    [
      dados.nome,
      dados.email,
      dados.telefone,
      dados.cpf,
      dados.renda,
      dados.score,
      dados.avaliacao,
      dados.status,
      id,
    ],
  );

  return {
    sucesso: true,
    mensagem: "Locatário atualizado com sucesso!",
  };
}

async function excluir(id) {
  await db.execute(
    `
    DELETE FROM locatarios
    WHERE id = ?
    `,
    [id],
  );

  return {
    sucesso: true,
    mensagem: "Locatário removido com sucesso!",
  };
}

module.exports = {
  criar,
  listarTodos,
  buscarPorId,
  buscarPorUsuarioId,
  atualizar,
  excluir,
};
