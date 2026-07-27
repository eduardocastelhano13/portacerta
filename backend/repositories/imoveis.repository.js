const db = require("../config/database");
const avaliacoesRepository = require("./avaliacoes.repository");

async function cadastrar(imovel) {
  const sql = `
   INSERT INTO imoveis(

    proprietario_id,
    titulo,
    descricao,
    finalidade,
    tipo,
    valor,
    condominio,
    iptu,
    area,
    quartos,
    banheiros,
    vagas,
    mobiliado,
    aceita_pet,
    endereco,
    numero,
    complemento,
    bairro,
    cidade,
    estado,
    cep,
    status

)
VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `;

  const valores = [
    imovel.proprietario_id,
    imovel.titulo,
    imovel.descricao,
    imovel.finalidade,
    imovel.tipo,
    imovel.valor,
    imovel.condominio,
    imovel.iptu,
    imovel.area,
    imovel.quartos,
    imovel.banheiros,
    imovel.vagas,
    imovel.mobiliado,
    imovel.aceita_pet,
    imovel.endereco,
    imovel.numero,
    imovel.complemento,
    imovel.bairro,
    imovel.cidade,
    imovel.estado,
    imovel.cep,
    imovel.status || "Disponível",
  ];

  const [resultado] = await db.execute(sql, valores);

  return {
    sucesso: true,
    mensagem: "Imóvel cadastrado com sucesso!",
    id: resultado.insertId,
  };
}

async function listar() {
  const [rows] = await db.execute(`
        SELECT
            i.*,
            (
              SELECT CONCAT('/uploads/imoveis/', i.id, '/', img.arquivo)
              FROM imoveis_imagens img
              WHERE img.imovel_id = i.id
              ORDER BY img.principal DESC, img.criado_em ASC, img.id ASC
              LIMIT 1
            ) AS imagem_principal_url
        FROM
            imoveis i
        ORDER BY
            i.criado_em DESC
    `);

  return rows;
}

async function listarDisponiveis() {
  const [rows] = await db.execute(`
        SELECT
            i.*,
            (
              SELECT CONCAT('/uploads/imoveis/', i.id, '/', img.arquivo)
              FROM imoveis_imagens img
              WHERE img.imovel_id = i.id
              ORDER BY img.principal DESC, img.criado_em ASC, img.id ASC
              LIMIT 1
            ) AS imagem_principal_url
        FROM
            imoveis i
        WHERE
            LOWER(i.status) LIKE 'dispon%'
        ORDER BY
            i.criado_em DESC
    `);

  return rows;
}

async function buscarPorId(id) {
  await avaliacoesRepository.ensureAvaliacoesTable();

  const [rows] = await db.execute(
    `
    SELECT
      i.*,
      p.id AS proprietario_id,
      p.usuario_id AS proprietario_usuario_id,
      u.nome AS proprietario_nome,
      u.telefone AS proprietario_telefone,
      ar.media AS proprietario_avaliacao_media,
      COALESCE(ar.total, 0) AS proprietario_total_avaliacoes
    FROM imoveis i
    LEFT JOIN proprietarios p
      ON p.id = i.proprietario_id
    LEFT JOIN usuarios u
      ON u.id = p.usuario_id
    LEFT JOIN (
      SELECT
        proprietario_id,
        ROUND(AVG(nota), 1) AS media,
        COUNT(*) AS total
      FROM avaliacoes_proprietarios
      GROUP BY proprietario_id
    ) ar
      ON ar.proprietario_id = p.id
    WHERE i.id = ?
    `,
    [id],
  );

  const imovel = rows[0];

  if (!imovel) return undefined;

  return {
    ...imovel,
    proprietario: {
      id: imovel.proprietario_id,
      usuario_id: imovel.proprietario_usuario_id,
      nome: imovel.proprietario_nome,
      telefone: imovel.proprietario_telefone,
      avaliacao_media:
        imovel.proprietario_avaliacao_media === null
          ?null
          : Number(imovel.proprietario_avaliacao_media),
      total_avaliacoes: Number(imovel.proprietario_total_avaliacoes || 0),
    },
  };
}
module.exports = {
  cadastrar,
  listar,
  listarDisponiveis,
  buscarPorId,
  atualizar,
  excluir,
  meusImoveis,
  atualizarStatus,
};
async function atualizar(id, imovel) {
  const sql = `
        UPDATE imoveis
        SET
            titulo=?,
            descricao=?,
            finalidade=?,
            tipo=?,
            valor=?,
            condominio=?,
            iptu=?,
            area=?,
            quartos=?,
            banheiros=?,
            vagas=?,
            mobiliado=?,
            aceita_pet=?,
            endereco=?,
            numero=?,
            complemento=?,
            bairro=?,
            cidade=?,
            estado=?,
            cep=?,
            status=?
        WHERE id = ? AND proprietario_id = ?
    `;

  const valores = [
    imovel.titulo,
    imovel.descricao,
    imovel.finalidade,
    imovel.tipo,
    imovel.valor,
    imovel.condominio,
    imovel.iptu,
    imovel.area,
    imovel.quartos,
    imovel.banheiros,
    imovel.vagas,
    imovel.mobiliado,
    imovel.aceita_pet,
    imovel.endereco,
    imovel.numero,
    imovel.complemento,
    imovel.bairro,
    imovel.cidade,
    imovel.estado,
    imovel.cep,
    imovel.status,
    id,
    imovel.proprietario_id,
  ];

  const [resultado] = await db.execute(sql, valores);

  return {
    sucesso: true,
    mensagem: "Imóvel atualizado com sucesso!",
  };
}
async function excluir(id, proprietario_id) {
  const sql = `
        DELETE FROM imoveis
        WHERE id = ? AND proprietario_id = ?
    `;

  const [resultado] = await db.execute(sql, [id, proprietario_id]);

  return {
    sucesso: true,
    mensagem: "Imóvel excluído com sucesso!",
  };
}
async function meusImoveis(proprietario_id) {
  const sql = `
        SELECT *
        FROM imoveis
        WHERE proprietario_id = ?
        ORDER BY criado_em DESC
    `;

  const [rows] = await db.execute(sql, [proprietario_id]);

  return rows;
}
async function atualizarStatus(id, status) {
  await db.execute(
    `
    UPDATE imoveis
    SET status = ?
    WHERE id = ?
    `,
    [status, id],
  );

  return {
    sucesso: true,
    mensagem: "Status do imóvel atualizado com sucesso!",
  };
}
