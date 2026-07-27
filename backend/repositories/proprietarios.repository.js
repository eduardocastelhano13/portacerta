const db = require("../config/database");

async function criar(usuarioId) {
  await db.execute(
    `
    INSERT INTO proprietarios (usuario_id)
    VALUES (?)
    `,
    [usuarioId],
  );
}

async function listarTodos() {
  const [rows] = await db.execute(`
    SELECT
      p.id,
      p.usuario_id,
      u.nome,
      u.email,
      u.telefone,
      u.cpf,
      COUNT(i.id) AS quantidade_imoveis,
      p.avaliacao,
      p.status,
      p.criado_em
    FROM proprietarios p
    INNER JOIN usuarios u
      ON u.id = p.usuario_id
    LEFT JOIN imoveis i
      ON i.proprietario_id = p.id
    WHERE COALESCE(u.conta_excluida, 0) = 0
    GROUP BY
      p.id,
      p.usuario_id,
      u.nome,
      u.email,
      u.telefone,
      u.cpf,
      p.avaliacao,
      p.status,
      p.criado_em
    ORDER BY u.nome
  `);

  return rows;
}

async function buscarPorId(id) {
  const [rows] = await db.execute(
    `
    SELECT
      p.id,
      p.usuario_id,
      u.nome,
      u.email,
      u.telefone,
      u.cpf,
      COUNT(i.id) AS quantidade_imoveis,
      p.avaliacao,
      p.status,
      p.criado_em
    FROM proprietarios p
    INNER JOIN usuarios u
      ON u.id = p.usuario_id
    LEFT JOIN imoveis i
      ON i.proprietario_id = p.id
    WHERE p.id = ?
      AND COALESCE(u.conta_excluida, 0) = 0
    GROUP BY
      p.id,
      p.usuario_id,
      u.nome,
      u.email,
      u.telefone,
      u.cpf,
      p.avaliacao,
      p.status,
      p.criado_em
    `,
    [id],
  );

  return rows[0];
}

async function listarImoveisPorProprietario(id) {
  const [rows] = await db.execute(
    `
    SELECT
      i.*,
      (
        SELECT CONCAT('/uploads/imoveis/', i.id, '/', img.arquivo)
        FROM imoveis_imagens img
        WHERE img.imovel_id = i.id
        ORDER BY img.principal DESC, img.criado_em ASC, img.id ASC
        LIMIT 1
      ) AS imagem_principal_url
    FROM imoveis i
    WHERE i.proprietario_id = ?
    ORDER BY i.criado_em DESC
    `,
    [id],
  );

  return rows;
}

async function atualizar(id, dados) {
  // Atualiza dados do usuário
  await db.execute(
    `
    UPDATE usuarios u
    INNER JOIN proprietarios p
      ON u.id = p.usuario_id
    SET
      u.nome = ?,
      u.email = ?,
      u.telefone = ?,
      u.cpf = ?,
      p.avaliacao = ?,
      p.status = ?
    WHERE p.id = ?
    `,
    [
      dados.nome,
      dados.email,
      dados.telefone,
      dados.cpf,
      dados.avaliacao,
      dados.status,
      id,
    ],
  );

  return {
    sucesso: true,
    mensagem: "Proprietário atualizado com sucesso!",
  };
}

async function excluir(id) {
  // Remove apenas o registro de proprietário.
  // O usuário continua existindo.
  await db.execute(
    `
    DELETE FROM proprietarios
    WHERE id = ?
    `,
    [id],
  );

  return {
    sucesso: true,
    mensagem: "Proprietário removido com sucesso!",
  };
}
async function buscarPorUsuarioId(usuarioId) {
  const [rows] = await db.execute(
    `
    SELECT p.id
    FROM proprietarios p
    INNER JOIN usuarios u
      ON u.id = p.usuario_id
    WHERE p.usuario_id = ?
      AND COALESCE(u.conta_excluida, 0) = 0
    `,
    [usuarioId],
  );

  return rows[0];
}
module.exports = {
  criar,
  listarTodos,
  buscarPorId,
  listarImoveisPorProprietario,
  atualizar,
  excluir,
  buscarPorUsuarioId,
};
