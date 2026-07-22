const db = require("../config/database");

class ContratosRepository {
  async listarTodos() {
    const [rows] = await db.query(`
    SELECT
      c.*,

      i.titulo AS imovel,
      i.finalidade AS finalidade,

      up.nome AS proprietario,

      ul.nome AS locatario

    FROM contratos c

    LEFT JOIN imoveis i
      ON c.id_imovel = i.id

    LEFT JOIN proprietarios p
      ON c.id_proprietario = p.id

    LEFT JOIN usuarios up
      ON p.usuario_id = up.id

    LEFT JOIN locatarios l
      ON c.id_locatario = l.id

    LEFT JOIN usuarios ul
      ON l.usuario_id = ul.id

    ORDER BY c.id DESC
  `);

    return rows;
  }

  async buscarPorId(id) {
    const [rows] = await db.query(
      `
      SELECT
        c.*,
        i.titulo AS imovel,
        i.finalidade AS finalidade,
        i.valor AS valor,
        up.nome AS proprietario,
        ul.nome AS locatario,
        CASE
          WHEN c.nome_arquivo IS NOT NULL THEN CONCAT('/uploads/', c.nome_arquivo)
          ELSE NULL
        END AS arquivo_url
      FROM contratos c
      LEFT JOIN imoveis i
        ON c.id_imovel = i.id
      LEFT JOIN proprietarios p
        ON c.id_proprietario = p.id
      LEFT JOIN usuarios up
        ON p.usuario_id = up.id
      LEFT JOIN locatarios l
        ON c.id_locatario = l.id
      LEFT JOIN usuarios ul
        ON l.usuario_id = ul.id
      WHERE c.id = ?
      `,
      [id],
    );

    return rows[0];
  }

  async listarMeusPorProprietario(idProprietario) {
    const [rows] = await db.query(
      `
      SELECT
        c.*,
        i.titulo AS imovel,
        i.finalidade AS finalidade,
        i.valor AS valor,
        ul.nome AS locatario,
        ul.nome AS cliente,
        CASE
          WHEN c.nome_arquivo IS NOT NULL THEN CONCAT('/uploads/', c.nome_arquivo)
          ELSE NULL
        END AS arquivo_url
      FROM contratos c
      LEFT JOIN imoveis i
        ON c.id_imovel = i.id
      LEFT JOIN locatarios l
        ON c.id_locatario = l.id
      LEFT JOIN usuarios ul
        ON l.usuario_id = ul.id
      WHERE c.id_proprietario = ?
      ORDER BY c.id DESC
      `,
      [idProprietario],
    );

    return rows;
  }

  async listarMeusPorLocatario(idLocatario) {
    const [rows] = await db.query(
      `
      SELECT
        c.*,
        i.titulo AS imovel,
        i.finalidade AS finalidade,
        i.valor AS valor,
        up.nome AS proprietario,
        CASE
          WHEN c.nome_arquivo IS NOT NULL THEN CONCAT('/uploads/', c.nome_arquivo)
          ELSE NULL
        END AS arquivo_url
      FROM contratos c
      LEFT JOIN imoveis i
        ON c.id_imovel = i.id
      LEFT JOIN proprietarios p
        ON c.id_proprietario = p.id
      LEFT JOIN usuarios up
        ON p.usuario_id = up.id
      WHERE c.id_locatario = ?
      ORDER BY c.id DESC
      `,
      [idLocatario],
    );

    return rows;
  }

  async cadastrar(dados) {
    const [result] = await db.query(
      `
      INSERT INTO contratos
      (
        codigo,
        id_imovel,
        id_proprietario,
        id_locatario,
        nome_arquivo,
        caminho_arquivo,
        data_inicio,
        data_fim,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        dados.codigo,
        dados.id_imovel,
        dados.id_proprietario,
        dados.id_locatario,
        dados.nome_arquivo,
        dados.caminho_arquivo,
        dados.data_inicio,
        dados.data_fim,
        dados.status,
      ],
    );

    return result.insertId;
  }

  async atualizar(id, dados) {
    await db.query(
      `
      UPDATE contratos
      SET
        id_imovel = ?,
        id_proprietario = ?,
        id_locatario = ?,
        nome_arquivo = ?,
        caminho_arquivo = ?,
        data_inicio = ?,
        data_fim = ?,
        status = ?
      WHERE id = ?
      `,
      [
        dados.id_imovel,
        dados.id_proprietario,
        dados.id_locatario,
        dados.nome_arquivo,
        dados.caminho_arquivo,
        dados.data_inicio,
        dados.data_fim,
        dados.status,
        id,
      ],
    );
  }
  async contratoAtivoPorImovel(imovelId) {
    const [rows] = await db.query(
      `
    SELECT id
    FROM contratos
    WHERE id_imovel = ?
      AND status = 'ativo'
    LIMIT 1
    `,
      [imovelId],
    );

    return rows[0];
  }
  async excluir(id) {
    await db.query(
      `
      DELETE FROM contratos
      WHERE id = ?
      `,
      [id],
    );
  }
}

module.exports = new ContratosRepository();
