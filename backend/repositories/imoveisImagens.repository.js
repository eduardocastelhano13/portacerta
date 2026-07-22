const db = require("../config/database");

async function cadastrar(imovelId, arquivo, principal = false) {
  const [resultado] = await db.execute(
    `
    INSERT INTO imoveis_imagens
    (
      imovel_id,
      arquivo,
      principal
    )
    VALUES (?, ?, ?)
    `,
    [imovelId, arquivo, principal],
  );

  return {
    sucesso: true,
    id: resultado.insertId,
    imovel_id: Number(imovelId),
    arquivo,
    principal: Boolean(principal),
  };
}

async function listar(imovelId) {
  const [rows] = await db.execute(
    `
    SELECT *
    FROM imoveis_imagens
    WHERE imovel_id = ?
    ORDER BY principal DESC, criado_em ASC
    `,
    [imovelId],
  );

  return rows;
}

async function contarImagens(imovelId) {
  const [[resultado]] = await db.execute(
    `
    SELECT COUNT(*) AS total
    FROM imoveis_imagens
    WHERE imovel_id = ?
    `,
    [imovelId],
  );

  return resultado.total;
}

async function possuiImagemPrincipal(imovelId) {
  const [[resultado]] = await db.execute(
    `
    SELECT COUNT(*) AS total
    FROM imoveis_imagens
    WHERE imovel_id = ?
      AND principal = TRUE
    `,
    [imovelId],
  );

  return resultado.total > 0;
}

async function buscarPorId(id) {
  const [rows] = await db.execute(
    `
    SELECT *
    FROM imoveis_imagens
    WHERE id = ?
    `,
    [id],
  );

  return rows[0];
}

async function excluir(id) {
  await db.execute(
    `
    DELETE
    FROM imoveis_imagens
    WHERE id = ?
    `,
    [id],
  );

  return {
    sucesso: true,
  };
}

async function definirPrincipal(id, imovelId) {
  await db.execute(
    `
    UPDATE imoveis_imagens
    SET principal = FALSE
    WHERE imovel_id = ?
    `,
    [imovelId],
  );

  await db.execute(
    `
    UPDATE imoveis_imagens
    SET principal = TRUE
    WHERE id = ?
    `,
    [id],
  );

  return {
    sucesso: true,
  };
}

module.exports = {
  cadastrar,
  listar,
  contarImagens,
  possuiImagemPrincipal,
  buscarPorId,
  excluir,
  definirPrincipal,
};
