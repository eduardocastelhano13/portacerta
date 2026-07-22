const db = require("../config/database");

async function listarPorUsuario(usuarioId, baseUrl = "") {
  const [rows] = await db.execute(
    `
    SELECT
      f.id,
      f.usuario_id,
      f.imovel_id,
      f.criado_em,
      i.titulo,
      i.descricao,
      i.tipo,
      i.finalidade,
      i.valor,
      i.endereco,
      i.numero,
      i.bairro,
      i.cidade,
      i.estado,
      i.status,
      up.nome AS proprietario,
      (
        SELECT CONCAT('/uploads/imoveis/', i.id, '/', img.arquivo)
        FROM imoveis_imagens img
        WHERE img.imovel_id = i.id
        ORDER BY img.principal DESC, img.criado_em ASC, img.id ASC
        LIMIT 1
      ) AS imagem_principal_url
    FROM favoritos f
    INNER JOIN imoveis i
      ON i.id = f.imovel_id
    LEFT JOIN proprietarios p
      ON p.id = i.proprietario_id
    LEFT JOIN usuarios up
      ON up.id = p.usuario_id
    WHERE f.usuario_id = ?
    ORDER BY f.criado_em DESC, f.id DESC
    `,
    [usuarioId],
  );

  return rows.map((row) => ({
    ...row,
    imagem_principal_url: normalizarUrl(baseUrl, row.imagem_principal_url),
  }));
}

async function buscarPorUsuarioEImovel(usuarioId, imovelId) {
  const [rows] = await db.execute(
    `
    SELECT *
    FROM favoritos
    WHERE usuario_id = ? AND imovel_id = ?
    LIMIT 1
    `,
    [usuarioId, imovelId],
  );

  return rows[0];
}

async function buscarPorId(id) {
  const [rows] = await db.execute(
    `
    SELECT *
    FROM favoritos
    WHERE id = ?
    `,
    [id],
  );

  return rows[0];
}

async function adicionar(usuarioId, imovelId) {
  const existente = await buscarPorUsuarioEImovel(usuarioId, imovelId);

  if (existente) {
    return existente.id;
  }

  const [resultado] = await db.execute(
    `
    INSERT INTO favoritos (usuario_id, imovel_id)
    VALUES (?, ?)
    `,
    [usuarioId, imovelId],
  );

  return resultado.insertId;
}

async function remover(id, usuarioId) {
  const [resultado] = await db.execute(
    `
    DELETE FROM favoritos
    WHERE id = ? AND usuario_id = ?
    `,
    [id, usuarioId],
  );

  return resultado.affectedRows;
}

function normalizarUrl(baseUrl, url) {
  if (!url) return null;
  const normalizada = String(url).replace(/\\/g, "/");
  if (/^https?:\/\//i.test(normalizada)) return normalizada;
  return `${baseUrl}${normalizada.startsWith("/") ?"" : "/"}${normalizada}`;
}

module.exports = {
  listarPorUsuario,
  buscarPorUsuarioEImovel,
  buscarPorId,
  adicionar,
  remover,
};
