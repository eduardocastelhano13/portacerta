const db = require("../config/database");

let visitasSchemaReady = false;

const STATUS_ATIVOS = ["PENDENTE", "APROVADA"];

function formatDate(value) {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  return new Date(value).toISOString().slice(0, 10);
}

function normalizeTime(value) {
  return String(value || "").slice(0, 5);
}

function normalizeStatus(status) {
  const raw = String(status || "").trim().toUpperCase();
  const map = {
    PENDENTE: "pendente",
    APROVADA: "aceita",
    ACEITA: "aceita",
    VISITA_LIBERADA: "aceita",
    RECUSADA: "recusada",
    CANCELADA: "cancelada",
    REALIZADA: "concluida",
    CONCLUIDA: "concluida",
  };

  return map[raw] || raw.toLowerCase();
}

function normalizeRow(row) {
  if (!row) return row;

  const dataVisita = formatDate(row.data_visita);
  const horario = normalizeTime(row.horario);

  return {
    ...row,
    imovel_id: row.imovel_id || row.id_imovel,
    usuario_id: row.usuario_id || row.locatario_usuario_id || row.criado_por,
    proprietario_id: row.proprietario_id || row.id_proprietario,
    data_visita: dataVisita,
    horario,
    status: normalizeStatus(row.status),
    criado_em: row.criado_em || row.created_at || row.data_solicitacao,
    atualizado_em: row.atualizado_em || row.updated_at,
    imagem: row.imagem || row.imagem_principal_url,
  };
}

async function columnExists(columnName) {
  const [rows] = await db.execute(
    `
    SELECT COLUMN_NAME
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'visitas'
      AND COLUMN_NAME = ?
    `,
    [columnName],
  );

  return rows.length > 0;
}

async function indexExists(indexName) {
  const [rows] = await db.execute(
    `
    SELECT INDEX_NAME
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'visitas'
      AND INDEX_NAME = ?
    `,
    [indexName],
  );

  return rows.length > 0;
}

async function ensureVisitasSchema() {
  if (visitasSchemaReady) return;

  if (!(await columnExists("telefone"))) {
    await db.execute(`
      ALTER TABLE visitas
      ADD COLUMN telefone VARCHAR(30) NULL AFTER horario
    `);
  }

  if (!(await columnExists("quantidade_pessoas"))) {
    await db.execute(`
      ALTER TABLE visitas
      ADD COLUMN quantidade_pessoas INT NOT NULL DEFAULT 1 AFTER telefone
    `);
  }

  if (!(await columnExists("criado_por_admin_id"))) {
    await db.execute(`
      ALTER TABLE visitas
      ADD COLUMN criado_por_admin_id INT NULL AFTER criado_por
    `);
  }

  if (!(await indexExists("idx_visitas_agenda"))) {
    await db.execute(`
      ALTER TABLE visitas
      ADD INDEX idx_visitas_agenda (id_imovel, data_visita, horario, status)
    `);
  }

  if (!(await indexExists("idx_visitas_locatario"))) {
    await db.execute(`
      ALTER TABLE visitas
      ADD INDEX idx_visitas_locatario (id_locatario, status)
    `);
  }

  if (!(await indexExists("idx_visitas_proprietario"))) {
    await db.execute(`
      ALTER TABLE visitas
      ADD INDEX idx_visitas_proprietario (id_proprietario, status)
    `);
  }

  visitasSchemaReady = true;
}

function selectVisitasBase() {
  return `
    SELECT
      v.*,
      v.id_imovel AS imovel_id,
      v.id_proprietario AS proprietario_id,
      l.usuario_id AS locatario_usuario_id,
      l.usuario_id AS usuario_id,
      i.titulo AS imovel,
      i.titulo,
      CONCAT_WS(', ', i.endereco, i.numero, i.bairro, i.cidade, i.estado) AS endereco,
      (
        SELECT CONCAT('/uploads/imoveis/', i.id, '/', img.arquivo)
        FROM imoveis_imagens img
        WHERE img.imovel_id = i.id
        ORDER BY img.principal DESC, img.criado_em ASC, img.id ASC
        LIMIT 1
      ) AS imagem_principal_url,
      up.nome AS proprietario,
      uv.nome AS visitante,
      uv.nome AS locatario,
      uv.telefone AS telefone_usuario,
      uv.email AS visitante_email
    FROM visitas v
    INNER JOIN imoveis i
      ON i.id = v.id_imovel
    INNER JOIN proprietarios p
      ON p.id = v.id_proprietario
    INNER JOIN usuarios up
      ON up.id = p.usuario_id
    INNER JOIN locatarios l
      ON l.id = v.id_locatario
    INNER JOIN usuarios uv
      ON uv.id = l.usuario_id
  `;
}

async function listarTodos() {
  await ensureVisitasSchema();

  const [rows] = await db.query(`
    ${selectVisitasBase()}
    ORDER BY v.data_visita DESC, v.horario DESC, v.id DESC
  `);

  return rows.map(normalizeRow);
}

async function buscarPorId(id) {
  await ensureVisitasSchema();

  const [rows] = await db.query(
    `
    ${selectVisitasBase()}
    WHERE v.id = ?
    LIMIT 1
    `,
    [id],
  );

  return normalizeRow(rows[0]);
}

async function cadastrar(dados) {
  await ensureVisitasSchema();

  const [result] = await db.query(
    `
    INSERT INTO visitas
    (
      codigo,
      id_imovel,
      id_locatario,
      id_proprietario,
      criado_por,
      origem,
      data_visita,
      horario,
      telefone,
      quantidade_pessoas,
      observacoes,
      observacao_interna,
      prazo_resposta,
      status
    )
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `,
    [
      dados.codigo,
      dados.id_imovel,
      dados.id_locatario,
      dados.id_proprietario,
      dados.criado_por,
      dados.origem,
      dados.data_visita,
      dados.horario,
      dados.telefone,
      dados.quantidade_pessoas,
      dados.observacoes,
      dados.observacao_interna,
      dados.prazo_resposta,
      dados.status,
    ],
  );

  return result.insertId;
}

async function cadastrarPorAdminComAuditoria(dados, auditoria) {
  await ensureVisitasSchema();

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [result] = await connection.query(
      `
      INSERT INTO visitas
      (
        codigo,
        id_imovel,
        id_locatario,
        id_proprietario,
        criado_por,
        criado_por_admin_id,
        origem,
        data_visita,
        horario,
        telefone,
        quantidade_pessoas,
        observacoes,
        observacao_interna,
        prazo_resposta,
        status
      )
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `,
      [
        dados.codigo,
        dados.id_imovel,
        dados.id_locatario,
        dados.id_proprietario,
        dados.criado_por,
        dados.criado_por_admin_id,
        dados.origem,
        dados.data_visita,
        dados.horario,
        dados.telefone,
        dados.quantidade_pessoas,
        dados.observacoes,
        dados.observacao_interna,
        dados.prazo_resposta,
        dados.status,
      ],
    );

    const visitaId = result.insertId;

    await connection.execute(
      `
      INSERT INTO auditoria_admin
      (
        administrador_id,
        usuario_alvo_id,
        acao,
        dados_anteriores,
        dados_novos,
        ip_origem,
        user_agent
      )
      VALUES (?,?,?,?,?,?,?)
      `,
      [
        auditoria.administrador_id,
        auditoria.usuario_alvo_id,
        "agendamento_visita_admin",
        null,
        JSON.stringify({
          visita_id: visitaId,
          imovel_id: dados.id_imovel,
          locatario_id: dados.id_locatario,
          proprietario_id: dados.id_proprietario,
          data_visita: dados.data_visita,
          horario: dados.horario,
          origem: dados.origem,
          status: dados.status,
        }),
        auditoria.ip_origem || null,
        String(auditoria.user_agent || "").slice(0, 255) || null,
      ],
    );

    await connection.commit();

    return visitaId;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function listarPendentes() {
  await ensureVisitasSchema();

  const [rows] = await db.query(
    `
    ${selectVisitasBase()}
    WHERE v.status = 'PENDENTE'
    ORDER BY v.data_solicitacao ASC
    `,
  );

  return rows.map(normalizeRow);
}

async function listarPorLocatario(idLocatario) {
  await ensureVisitasSchema();

  const [rows] = await db.query(
    `
    ${selectVisitasBase()}
    WHERE v.id_locatario = ?
    ORDER BY v.data_visita DESC, v.horario DESC, v.id DESC
    `,
    [idLocatario],
  );

  return rows.map(normalizeRow);
}

async function listarPorProprietario(idProprietario) {
  await ensureVisitasSchema();

  const [rows] = await db.query(
    `
    ${selectVisitasBase()}
    WHERE v.id_proprietario = ?
    ORDER BY v.data_visita DESC, v.horario DESC, v.id DESC
    `,
    [idProprietario],
  );

  return rows.map(normalizeRow);
}

async function atualizarStatus(id, status, campos = {}) {
  await ensureVisitasSchema();

  const updates = ["status = ?", "data_resposta = COALESCE(data_resposta, NOW())"];
  const valores = [status];

  if (campos.motivo_recusa !== undefined) {
    updates.push("motivo_recusa = ?");
    valores.push(campos.motivo_recusa);
  }

  if (campos.motivo_cancelamento !== undefined) {
    updates.push("motivo_cancelamento = ?");
    valores.push(campos.motivo_cancelamento);
  }

  if (status === "CONCLUIDA") {
    updates.push("data_realizacao = NOW()");
  }

  valores.push(id);

  const [result] = await db.query(
    `
    UPDATE visitas
    SET ${updates.join(", ")}
    WHERE id = ?
    `,
    valores,
  );

  return result.affectedRows;
}

async function atualizar(id, dados) {
  await ensureVisitasSchema();

  await db.query(
    `
    UPDATE visitas
    SET
      data_visita = ?,
      horario = ?,
      telefone = ?,
      quantidade_pessoas = ?,
      status = ?,
      observacoes = ?,
      observacao_interna = ?,
      data_resposta = ?,
      data_realizacao = ?,
      motivo_recusa = ?,
      motivo_cancelamento = ?
    WHERE id = ?
    `,
    [
      dados.data_visita,
      dados.horario,
      dados.telefone,
      dados.quantidade_pessoas,
      dados.status,
      dados.observacoes,
      dados.observacao_interna,
      dados.data_resposta,
      dados.data_realizacao,
      dados.motivo_recusa,
      dados.motivo_cancelamento,
      id,
    ],
  );
}

async function excluir(id) {
  await ensureVisitasSchema();

  await db.query(
    `
    DELETE FROM visitas
    WHERE id = ?
    `,
    [id],
  );
}

async function buscarSolicitacaoAtiva(idImovel, idLocatario, dataVisita, horario) {
  await ensureVisitasSchema();

  const [rows] = await db.query(
    `
    SELECT id
    FROM visitas
    WHERE id_imovel = ?
      AND id_locatario = ?
      AND data_visita = ?
      AND horario = ?
      AND status IN ('PENDENTE', 'APROVADA')
    LIMIT 1
    `,
    [idImovel, idLocatario, dataVisita, horario],
  );

  return rows[0];
}

async function buscarHorarioOcupado(idImovel, dataVisita, horario) {
  await ensureVisitasSchema();

  const [rows] = await db.query(
    `
    SELECT id
    FROM visitas
    WHERE id_imovel = ?
      AND data_visita = ?
      AND horario = ?
      AND status IN ('PENDENTE', 'APROVADA')
    LIMIT 1
    `,
    [idImovel, dataVisita, horario],
  );

  return rows[0];
}

async function buscarConflitoHorarioImovel(
  idImovel,
  dataVisita,
  horario,
  duracaoMinutos = 60,
) {
  await ensureVisitasSchema();

  const [rows] = await db.query(
    `
    SELECT id
    FROM visitas
    WHERE id_imovel = ?
      AND data_visita = ?
      AND status IN ('PENDENTE', 'APROVADA')
      AND ABS(TIME_TO_SEC(TIMEDIFF(TIME(horario), TIME(?)))) < ?
    LIMIT 1
    `,
    [idImovel, dataVisita, horario, Number(duracaoMinutos) * 60],
  );

  return rows[0];
}

async function listarHorariosOcupados(idImovel, dataVisita) {
  await ensureVisitasSchema();

  const [rows] = await db.query(
    `
    SELECT horario
    FROM visitas
    WHERE id_imovel = ?
      AND data_visita = ?
      AND status IN ('PENDENTE', 'APROVADA')
    `,
    [idImovel, dataVisita],
  );

  return rows.map((row) => normalizeTime(row.horario));
}

module.exports = {
  STATUS_ATIVOS,
  ensureVisitasSchema,
  listarTodos,
  buscarPorId,
  cadastrar,
  cadastrarPorAdminComAuditoria,
  listarPendentes,
  listarPorLocatario,
  listarPorProprietario,
  atualizarStatus,
  atualizar,
  excluir,
  buscarSolicitacaoAtiva,
  buscarHorarioOcupado,
  buscarConflitoHorarioImovel,
  listarHorariosOcupados,
};
