const db = require("../config/database");

let schemaReady = false;

async function getColumns(table) {
  const [rows] = await db.execute(`SHOW COLUMNS FROM ${table}`);

  return new Set(rows.map((row) => row.Field));
}

async function getIndexes(table) {
  const [rows] = await db.execute(`SHOW INDEX FROM ${table}`);

  return new Set(rows.map((row) => row.Key_name));
}

async function addColumnIfMissing(table, columns, name, definition) {
  if (columns.has(name)) return;

  await db.execute(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  columns.add(name);
}

async function addIndexIfMissing(table, indexes, name, definition) {
  if (indexes.has(name)) return;

  await db.execute(`ALTER TABLE ${table} ADD ${definition}`);
  indexes.add(name);
}

async function ensureInnoDb(table) {
  const [[row]] = await db.execute(
    `
    SELECT ENGINE
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
    LIMIT 1
    `,
    [table],
  );

  if (row && String(row.ENGINE || "").toUpperCase() !== "INNODB") {
    await db.execute(`ALTER TABLE ${table} ENGINE=InnoDB`);
  }
}

function criarErroRepositorio(mensagem, status = 400) {
  const error = new Error(mensagem);
  error.status = status;
  error.expose = status < 500;
  return error;
}

function normalizarTexto(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function imovelEstaDisponivel(status) {
  const normalizado = normalizarTexto(status);
  return normalizado === "disponivel" || normalizado.includes("dispon");
}

function formatDateOnly(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addMonths(value, months) {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  date.setMonth(date.getMonth() + months);
  return date;
}

function subtractDays(value, days) {
  const date = value instanceof Date ? new Date(value) : new Date(value);
  date.setDate(date.getDate() - days);
  return date;
}

function arredondarCentavos(value) {
  return Math.round(Number(value || 0) * 100);
}

function normalizarStatusMercadoPago(status) {
  const normalized = String(status || "pending").trim().toLowerCase();
  if (normalized === "canceled") return "cancelled";
  return normalized;
}

function metadataValor(metadata, campo) {
  const value = metadata?.[campo];
  if (value === undefined || value === null || value === "") return null;
  return String(value);
}

function validarMetadataPagamentoOficial(payment, pagamento) {
  const metadata = payment?.metadata || {};
  const comparacoes = [
    ["pagamento_id", pagamento.id],
    ["contrato_id", pagamento.contrato_id],
    ["imovel_id", pagamento.imovel_id],
    ["locatario_id", pagamento.locatario_id],
    ["proprietario_id", pagamento.proprietario_id],
    ["referencia_mes", pagamento.referencia_mes],
    ["numero_parcela", pagamento.numero_parcela],
    ["tipo_pagamento", pagamento.tipo_pagamento],
  ];

  for (const [campo, esperado] of comparacoes) {
    const recebido = metadataValor(metadata, campo);

    if (recebido !== null && String(esperado ?? "") !== recebido) {
      const error = new Error(
        "Metadata oficial do pagamento nao corresponde ao registro interno.",
      );
      error.status = 403;
      error.expose = true;
      throw error;
    }
  }
}

async function ensurePagamentosSchema() {
  if (schemaReady) return;

  await db.execute(`
    CREATE TABLE IF NOT EXISTS pagamentos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      usuario_id INT NOT NULL,
      valor DECIMAL(12,2) NOT NULL,
      tipo VARCHAR(60) NULL,
      metodo VARCHAR(60) NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'pending',
      mercado_pago_id VARCHAR(150) NULL,
      criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  await ensureInnoDb("usuarios");
  await ensureInnoDb("locatarios");
  await ensureInnoDb("proprietarios");
  await ensureInnoDb("imoveis");
  await ensureInnoDb("contratos");
  await ensureInnoDb("pagamentos");

  const pagamentoColumns = await getColumns("pagamentos");

  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "contrato_id",
    "contrato_id INT NULL AFTER id",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "locatario_id",
    "locatario_id INT NULL AFTER usuario_id",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "proprietario_id",
    "proprietario_id INT NULL AFTER locatario_id",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "imovel_id",
    "imovel_id INT NULL AFTER proprietario_id",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "mercado_pago_preference_id",
    "mercado_pago_preference_id VARCHAR(150) NULL AFTER mercado_pago_id",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "mercado_pago_payment_id",
    "mercado_pago_payment_id VARCHAR(150) NULL AFTER mercado_pago_preference_id",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "external_reference",
    "external_reference VARCHAR(100) NULL AFTER mercado_pago_payment_id",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "idempotency_key",
    "idempotency_key VARCHAR(100) NULL AFTER external_reference",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "tipo_pagamento",
    "tipo_pagamento VARCHAR(80) NULL AFTER idempotency_key",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "referencia_mes",
    "referencia_mes CHAR(7) NULL AFTER tipo_pagamento",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "numero_parcela",
    "numero_parcela INT NOT NULL DEFAULT 1 AFTER referencia_mes",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "valor_total",
    "valor_total DECIMAL(12,2) NULL AFTER valor",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "valor_comissao",
    "valor_comissao DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER valor_total",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "valor_proprietario",
    "valor_proprietario DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER valor_comissao",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "percentual_comissao",
    "percentual_comissao DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER valor_proprietario",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "status_detail",
    "status_detail VARCHAR(120) NULL AFTER status",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "forma_pagamento",
    "forma_pagamento VARCHAR(80) NULL AFTER metodo",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "ambiente",
    "ambiente VARCHAR(20) NOT NULL DEFAULT 'production' AFTER forma_pagamento",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "checkout_url",
    "checkout_url TEXT NULL AFTER ambiente",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "sandbox_checkout_url",
    "sandbox_checkout_url TEXT NULL AFTER checkout_url",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "vencimento",
    "vencimento DATE NULL AFTER sandbox_checkout_url",
  );
  await addColumnIfMissing(
    "pagamentos",
    pagamentoColumns,
    "pago_em",
    "pago_em DATETIME NULL AFTER atualizado_em",
  );

  await db.execute("ALTER TABLE pagamentos MODIFY status VARCHAR(40) NOT NULL DEFAULT 'pending'");
  await db.execute("ALTER TABLE pagamentos MODIFY tipo VARCHAR(60) NULL");
  await db.execute("ALTER TABLE pagamentos MODIFY metodo VARCHAR(60) NULL");
  await db.execute("UPDATE pagamentos SET valor_total = valor WHERE valor_total IS NULL");

  const contratoColumns = await getColumns("contratos");
  await addColumnIfMissing(
    "contratos",
    contratoColumns,
    "valor_aluguel",
    "valor_aluguel DECIMAL(12,2) NULL AFTER id_locatario",
  );
  await addColumnIfMissing(
    "contratos",
    contratoColumns,
    "comissao_primeiro_pagamento_cobrada",
    "comissao_primeiro_pagamento_cobrada TINYINT(1) NOT NULL DEFAULT 0",
  );
  await addColumnIfMissing(
    "contratos",
    contratoColumns,
    "data_comissao_primeiro_pagamento",
    "data_comissao_primeiro_pagamento DATETIME NULL",
  );
  await db.execute("ALTER TABLE contratos MODIFY status VARCHAR(40) DEFAULT 'ativo'");

  const indexes = await getIndexes("pagamentos");
  await addIndexIfMissing(
    "pagamentos",
    indexes,
    "idx_pagamentos_contrato_status",
    "INDEX idx_pagamentos_contrato_status (contrato_id, status)",
  );
  await addIndexIfMissing(
    "pagamentos",
    indexes,
    "idx_pagamentos_usuario",
    "INDEX idx_pagamentos_usuario (usuario_id)",
  );
  await addIndexIfMissing(
    "pagamentos",
    indexes,
    "uk_pagamentos_external_reference",
    "UNIQUE KEY uk_pagamentos_external_reference (external_reference)",
  );
  await addIndexIfMissing(
    "pagamentos",
    indexes,
    "uk_pagamentos_idempotency_key",
    "UNIQUE KEY uk_pagamentos_idempotency_key (idempotency_key)",
  );

  const contratoIndexes = await getIndexes("contratos");
  await addIndexIfMissing(
    "contratos",
    contratoIndexes,
    "idx_contratos_imovel_status",
    "INDEX idx_contratos_imovel_status (id_imovel, status)",
  );

  schemaReady = true;
}

function contratoSelectSql(lock = false) {
  return `
    SELECT
      c.*,
      i.titulo AS imovel,
      i.id AS imovel_id,
      COALESCE(c.valor_aluguel, i.valor) AS valor_aluguel,
      l.usuario_id AS locatario_usuario_id,
      ul.email AS locatario_email,
      ul.nome AS locatario_nome,
      up.nome AS proprietario_nome,
      p.usuario_id AS proprietario_usuario_id
    FROM contratos c
    LEFT JOIN imoveis i
      ON i.id = c.id_imovel
    LEFT JOIN locatarios l
      ON l.id = c.id_locatario
    LEFT JOIN usuarios ul
      ON ul.id = l.usuario_id
    LEFT JOIN proprietarios p
      ON p.id = c.id_proprietario
    LEFT JOIN usuarios up
      ON up.id = p.usuario_id
    WHERE c.id = ?
    ${lock ? "FOR UPDATE" : ""}
  `;
}

async function buscarContratoParaPagamento(id) {
  await ensurePagamentosSchema();

  const [rows] = await db.execute(contratoSelectSql(false), [id]);

  return rows[0];
}

async function buscarContratoParaPagamentoComLock(connection, id) {
  const [rows] = await connection.execute(contratoSelectSql(true), [id]);

  return rows[0];
}

async function buscarOuCriarLocatarioComLock(connection, usuarioId) {
  const [[locatarioAtual]] = await connection.execute(
    "SELECT id, usuario_id FROM locatarios WHERE usuario_id = ? ORDER BY id ASC LIMIT 1 FOR UPDATE",
    [usuarioId],
  );

  if (locatarioAtual) return locatarioAtual;

  await connection.execute(
    "INSERT INTO locatarios (usuario_id) VALUES (?)",
    [usuarioId],
  );

  const [[locatarioCriado]] = await connection.execute(
    "SELECT id, usuario_id FROM locatarios WHERE usuario_id = ? ORDER BY id ASC LIMIT 1 FOR UPDATE",
    [usuarioId],
  );

  return locatarioCriado;
}

async function buscarImovelParaAluguelComLock(connection, imovelId) {
  const [rows] = await connection.execute(
    `
    SELECT
      i.*,
      p.id AS proprietario_id,
      p.usuario_id AS proprietario_usuario_id,
      up.nome AS proprietario_nome,
      up.email AS proprietario_email
    FROM imoveis i
    INNER JOIN proprietarios p
      ON p.id = i.proprietario_id
    LEFT JOIN usuarios up
      ON up.id = p.usuario_id
    WHERE i.id = ?
    FOR UPDATE
    `,
    [imovelId],
  );

  return rows[0];
}

async function buscarContratosBloqueadoresDoImovel(connection, imovelId) {
  const [rows] = await connection.execute(
    `
    SELECT
      c.id,
      c.status,
      c.id_locatario,
      l.usuario_id AS locatario_usuario_id
    FROM contratos c
    LEFT JOIN locatarios l
      ON l.id = c.id_locatario
    WHERE c.id_imovel = ?
      AND c.status IN ('ativo', 'aguardando_pagamento')
    ORDER BY
      CASE c.status
        WHEN 'ativo' THEN 1
        WHEN 'aguardando_pagamento' THEN 2
        ELSE 3
      END,
      c.id DESC
    FOR UPDATE
    `,
    [imovelId],
  );

  return rows;
}

async function criarContratoAguardandoPagamento(connection, imovel, locatarioId) {
  const hoje = new Date();
  const dataInicio = formatDateOnly(hoje);
  const dataFim = formatDateOnly(subtractDays(addMonths(hoje, 12), 1));
  const codigo = `CON-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  const [result] = await connection.execute(
    `
    INSERT INTO contratos
    (
      codigo,
      id_imovel,
      id_proprietario,
      id_locatario,
      valor_aluguel,
      nome_arquivo,
      caminho_arquivo,
      data_inicio,
      data_fim,
      status
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      codigo,
      imovel.id,
      imovel.proprietario_id,
      locatarioId,
      imovel.valor,
      "checkout-mercado-pago",
      null,
      dataInicio,
      dataFim,
      "aguardando_pagamento",
    ],
  );

  return result.insertId;
}

async function prepararContratoPorImovelParaPagamentoComLock(connection, imovelId, usuario) {
  const imovel = await buscarImovelParaAluguelComLock(connection, imovelId);

  if (!imovel) {
    throw criarErroRepositorio("Imovel nao encontrado.", 404);
  }

  if (Number(imovel.proprietario_usuario_id) === Number(usuario.id)) {
    throw criarErroRepositorio("Proprietario nao pode alugar o proprio imovel.", 403);
  }

  if (!imovelEstaDisponivel(imovel.status)) {
    throw criarErroRepositorio("Este imovel nao esta disponivel para aluguel.", 409);
  }

  const locatario = await buscarOuCriarLocatarioComLock(connection, usuario.id);
  if (!locatario) {
    throw criarErroRepositorio("Nao foi possivel vincular o usuario ao contrato.", 409);
  }

  const contratosBloqueadores = await buscarContratosBloqueadoresDoImovel(
    connection,
    imovel.id,
  );

  const contratoAtivo = contratosBloqueadores.find(
    (contrato) => normalizarTexto(contrato.status) === "ativo",
  );
  if (contratoAtivo) {
    throw criarErroRepositorio("Este imovel ja possui um contrato ativo.", 409);
  }

  const contratoPendenteProprio = contratosBloqueadores.find(
    (contrato) =>
      normalizarTexto(contrato.status) === "aguardando pagamento" &&
      Number(contrato.locatario_usuario_id) === Number(usuario.id),
  );
  if (contratoPendenteProprio) {
    return buscarContratoParaPagamentoComLock(connection, contratoPendenteProprio.id);
  }

  const contratoPendenteOutro = contratosBloqueadores.find(
    (contrato) => normalizarTexto(contrato.status) === "aguardando pagamento",
  );
  if (contratoPendenteOutro) {
    throw criarErroRepositorio(
      "Este imovel ja possui uma locacao aguardando pagamento.",
      409,
    );
  }

  const contratoId = await criarContratoAguardandoPagamento(
    connection,
    imovel,
    locatario.id,
  );

  return buscarContratoParaPagamentoComLock(connection, contratoId);
}

async function listarContratosGeraveisPorLocatarioUsuario(
  usuarioId,
  connection = db,
) {
  await ensurePagamentosSchema();

  const [rows] = await connection.execute(
    `
    SELECT
      c.*,
      i.titulo AS imovel,
      i.id AS imovel_id,
      COALESCE(c.valor_aluguel, i.valor) AS valor_aluguel,
      l.usuario_id AS locatario_usuario_id,
      ul.email AS locatario_email,
      ul.nome AS locatario_nome,
      up.nome AS proprietario_nome,
      p.usuario_id AS proprietario_usuario_id
    FROM contratos c
    LEFT JOIN imoveis i
      ON i.id = c.id_imovel
    LEFT JOIN locatarios l
      ON l.id = c.id_locatario
    LEFT JOIN usuarios ul
      ON ul.id = l.usuario_id
    LEFT JOIN proprietarios p
      ON p.id = c.id_proprietario
    LEFT JOIN usuarios up
      ON up.id = p.usuario_id
    WHERE l.usuario_id = ?
      AND c.status IN ('ativo', 'aguardando_pagamento')
    ORDER BY c.data_inicio ASC, c.id ASC
    `,
    [usuarioId],
  );

  return rows;
}

async function listarContratosGeraveisPorProprietarioUsuario(
  usuarioId,
  connection = db,
) {
  await ensurePagamentosSchema();

  const [rows] = await connection.execute(
    `
    SELECT
      c.*,
      i.titulo AS imovel,
      i.id AS imovel_id,
      COALESCE(c.valor_aluguel, i.valor) AS valor_aluguel,
      l.usuario_id AS locatario_usuario_id,
      ul.email AS locatario_email,
      ul.nome AS locatario_nome,
      up.nome AS proprietario_nome,
      p.usuario_id AS proprietario_usuario_id
    FROM contratos c
    LEFT JOIN imoveis i
      ON i.id = c.id_imovel
    LEFT JOIN locatarios l
      ON l.id = c.id_locatario
    LEFT JOIN usuarios ul
      ON ul.id = l.usuario_id
    LEFT JOIN proprietarios p
      ON p.id = c.id_proprietario
    LEFT JOIN usuarios up
      ON up.id = p.usuario_id
    WHERE p.usuario_id = ?
      AND c.status IN ('ativo', 'aguardando_pagamento')
    ORDER BY c.data_inicio ASC, c.id ASC
    `,
    [usuarioId],
  );

  return rows;
}

async function listarContratosGeraveisTodos(connection = db) {
  await ensurePagamentosSchema();

  const [rows] = await connection.execute(
    `
    SELECT
      c.*,
      i.titulo AS imovel,
      i.id AS imovel_id,
      COALESCE(c.valor_aluguel, i.valor) AS valor_aluguel,
      l.usuario_id AS locatario_usuario_id,
      ul.email AS locatario_email,
      ul.nome AS locatario_nome,
      up.nome AS proprietario_nome,
      p.usuario_id AS proprietario_usuario_id
    FROM contratos c
    LEFT JOIN imoveis i
      ON i.id = c.id_imovel
    LEFT JOIN locatarios l
      ON l.id = c.id_locatario
    LEFT JOIN usuarios ul
      ON ul.id = l.usuario_id
    LEFT JOIN proprietarios p
      ON p.id = c.id_proprietario
    LEFT JOIN usuarios up
      ON up.id = p.usuario_id
    WHERE c.status IN ('ativo', 'aguardando_pagamento')
    ORDER BY c.data_inicio ASC, c.id ASC
    `,
  );

  return rows;
}

async function listarMensalidadesExistentesPorContrato(
  connection,
  contratoId,
) {
  const [rows] = await connection.execute(
    `
    SELECT *
    FROM pagamentos
    WHERE contrato_id = ?
    ORDER BY numero_parcela ASC, vencimento ASC, id ASC
    FOR UPDATE
    `,
    [contratoId],
  );

  return rows;
}

async function buscarPagamentoPorContratoReferenciaComLock(
  connection,
  contratoId,
  referenciaMes,
) {
  const [rows] = await connection.execute(
    `
    SELECT *
    FROM pagamentos
    WHERE contrato_id = ?
      AND referencia_mes = ?
    LIMIT 1
    FOR UPDATE
    `,
    [contratoId, referenciaMes],
  );

  return rows[0] || null;
}

async function existePrimeiroPagamentoComissaoAprovado(connection, contratoId) {
  const [[row]] = await connection.execute(
    `
    SELECT COUNT(*) AS total
    FROM pagamentos
    WHERE contrato_id = ?
      AND status = 'approved'
      AND (
        tipo_pagamento = 'primeiro_pagamento_comissao'
        OR valor_comissao > 0
      )
    `,
    [contratoId],
  );

  return Number(row?.total || 0) > 0;
}

async function buscarProximaMensalidadeCobravelComLock(
  connection,
  contratoId,
  usuarioId,
) {
  const [rows] = await connection.execute(
    `
    SELECT *
    FROM pagamentos
    WHERE contrato_id = ?
      AND usuario_id = ?
      AND status NOT IN ('approved', 'refunded', 'charged_back')
    ORDER BY
      CASE
        WHEN status IN ('pending', 'in_process') THEN 0
        WHEN status IN ('rejected', 'cancelled', 'canceled') THEN 1
        ELSE 2
      END,
      vencimento IS NULL,
      vencimento ASC,
      numero_parcela ASC,
      id ASC
    LIMIT 1
    FOR UPDATE
    `,
    [contratoId, usuarioId],
  );

  return rows[0] || null;
}

async function criarPagamento(connection, dados) {
  const [result] = await connection.execute(
    `
    INSERT INTO pagamentos
    (
      contrato_id,
      usuario_id,
      locatario_id,
      proprietario_id,
      imovel_id,
      valor,
      valor_total,
      valor_comissao,
      valor_proprietario,
      percentual_comissao,
      tipo,
      tipo_pagamento,
      referencia_mes,
      numero_parcela,
      metodo,
      status,
      external_reference,
      idempotency_key,
      ambiente,
      vencimento
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      dados.contrato_id,
      dados.usuario_id,
      dados.locatario_id,
      dados.proprietario_id,
      dados.imovel_id,
      dados.valor_total,
      dados.valor_total,
      dados.valor_comissao,
      dados.valor_proprietario,
      dados.percentual_comissao,
      dados.tipo,
      dados.tipo_pagamento,
      dados.referencia_mes,
      dados.numero_parcela || 1,
      dados.metodo,
      dados.status,
      dados.external_reference,
      dados.idempotency_key,
      dados.ambiente,
      dados.vencimento,
    ],
  );

  return result.insertId;
}

async function atualizarPreferencia(id, preference) {
  await ensurePagamentosSchema();

  await db.execute(
    `
    UPDATE pagamentos
    SET
      mercado_pago_preference_id = ?,
      checkout_url = ?,
      sandbox_checkout_url = ?,
      status = 'pending'
    WHERE id = ?
    `,
    [
      preference.id || null,
      preference.init_point || null,
      preference.sandbox_init_point || null,
      id,
    ],
  );
}

async function buscarPorId(id, connection = db) {
  await ensurePagamentosSchema();

  const [rows] = await connection.execute("SELECT * FROM pagamentos WHERE id = ?", [id]);

  return rows[0];
}

async function buscarPorExternalReference(externalReference, connection = db) {
  const [rows] = await connection.execute(
    "SELECT * FROM pagamentos WHERE external_reference = ? LIMIT 1",
    [externalReference],
  );

  return rows[0];
}

async function buscarPorMercadoPagoPaymentId(paymentId, connection = db) {
  const [rows] = await connection.execute(
    `
    SELECT *
    FROM pagamentos
    WHERE mercado_pago_payment_id = ?
       OR mercado_pago_id = ?
    LIMIT 1
    `,
    [paymentId, paymentId],
  );

  return rows[0];
}

async function buscarPorPreferenceId(preferenceId, connection = db) {
  const [rows] = await connection.execute(
    "SELECT * FROM pagamentos WHERE mercado_pago_preference_id = ? LIMIT 1",
    [preferenceId],
  );

  return rows[0];
}

async function buscarMensalidadeParaPreferenciaComLock(
  connection,
  pagamentoId,
) {
  const [rows] = await connection.execute(
    `
    SELECT
      pg.*,
      c.codigo AS contrato_codigo,
      c.status AS contrato_status,
      c.data_inicio,
      c.data_fim,
      c.valor_aluguel AS contrato_valor_aluguel,
      i.titulo AS imovel,
      i.valor AS imovel_valor,
      l.usuario_id AS locatario_usuario_id,
      ul.email AS locatario_email,
      ul.nome AS locatario_nome,
      p.usuario_id AS proprietario_usuario_id,
      up.nome AS proprietario_nome
    FROM pagamentos pg
    LEFT JOIN contratos c
      ON c.id = pg.contrato_id
    LEFT JOIN imoveis i
      ON i.id = COALESCE(pg.imovel_id, c.id_imovel)
    LEFT JOIN locatarios l
      ON l.id = COALESCE(pg.locatario_id, c.id_locatario)
    LEFT JOIN usuarios ul
      ON ul.id = l.usuario_id
    LEFT JOIN proprietarios p
      ON p.id = COALESCE(pg.proprietario_id, c.id_proprietario)
    LEFT JOIN usuarios up
      ON up.id = p.usuario_id
    WHERE pg.id = ?
    LIMIT 1
    FOR UPDATE
    `,
    [pagamentoId],
  );

  return rows[0] || null;
}

async function prepararPagamentoParaPreferencia(
  connection,
  pagamentoId,
  { externalReference, idempotencyKey },
) {
  await connection.execute(
    `
    UPDATE pagamentos
    SET
      external_reference = COALESCE(external_reference, ?),
      idempotency_key = COALESCE(?, idempotency_key),
      status = CASE
        WHEN status IN ('approved', 'refunded', 'charged_back') THEN status
        ELSE 'pending'
      END
    WHERE id = ?
    `,
    [externalReference, idempotencyKey || null, pagamentoId],
  );
}

async function obterPagamentoParaUsuario({ pagamentoId, externalReference, usuarioId, perfil }) {
  await ensurePagamentosSchema();

  const params = [];
  const where = [];

  if (pagamentoId) {
    where.push("pg.id = ?");
    params.push(pagamentoId);
  }

  if (externalReference) {
    where.push("pg.external_reference = ?");
    params.push(externalReference);
  }

  if (!where.length) return null;

  const [rows] = await db.execute(
    `
    SELECT
      pg.*,
      c.codigo AS contrato_codigo,
      c.id_locatario,
      c.id_proprietario,
      l.usuario_id AS locatario_usuario_id
    FROM pagamentos pg
    LEFT JOIN contratos c
      ON c.id = pg.contrato_id
    LEFT JOIN locatarios l
      ON l.id = c.id_locatario
    WHERE (${where.join(" OR ")})
    LIMIT 1
    `,
    params,
  );

  const pagamento = rows[0];
  if (!pagamento) return null;

  const isAdmin = String(perfil || "").toLowerCase() === "admin";
  if (!isAdmin && Number(pagamento.locatario_usuario_id) !== Number(usuarioId)) {
    const error = new Error("Você não tem permissão para acessar este pagamento.");
    error.status = 403;
    throw error;
  }

  return pagamento;
}

async function obterPagamentoRetorno({
  pagamentoId,
  externalReference,
  preferenceId,
  usuarioId,
  perfil,
}) {
  await ensurePagamentosSchema();

  const params = [];
  const where = [];

  if (pagamentoId) {
    where.push("pg.id = ?");
    params.push(pagamentoId);
  }

  if (externalReference) {
    where.push("pg.external_reference = ?");
    params.push(externalReference);
  }

  if (preferenceId) {
    where.push("pg.mercado_pago_preference_id = ?");
    params.push(preferenceId);
  }

  if (!where.length) return null;

  const [rows] = await db.execute(
    `${pagamentosDetalheSql(`(${where.join(" OR ")})`)} LIMIT 1`,
    params,
  );

  const pagamento = rows[0];
  if (!pagamento) return null;

  const isAdmin = String(perfil || "").toLowerCase() === "admin";
  if (
    !isAdmin &&
    Number(pagamento.usuario_id) !== Number(usuarioId) &&
    Number(pagamento.locatario_usuario_id) !== Number(usuarioId)
  ) {
    const error = new Error("Voce nao tem permissao para acessar este pagamento.");
    error.status = 403;
    throw error;
  }

  return pagamento;
}

async function listarTodos() {
  await ensurePagamentosSchema();

  const [rows] = await db.execute(`
    SELECT
      pg.*,
      c.codigo AS contrato_codigo,
      i.titulo AS imovel,
      ul.nome AS locatario,
      up.nome AS proprietario
    FROM pagamentos pg
    LEFT JOIN contratos c
      ON c.id = pg.contrato_id
    LEFT JOIN imoveis i
      ON i.id = c.id_imovel
    LEFT JOIN locatarios l
      ON l.id = c.id_locatario
    LEFT JOIN usuarios ul
      ON ul.id = l.usuario_id
    LEFT JOIN proprietarios p
      ON p.id = c.id_proprietario
    LEFT JOIN usuarios up
      ON up.id = p.usuario_id
    ORDER BY pg.id DESC
    LIMIT 100
  `);

  return rows;
}

async function listarMensalidadesTodas() {
  await ensurePagamentosSchema();

  const [rows] = await db.execute(`
    ${pagamentosDetalheSql("1 = 1")}
    ORDER BY pg.vencimento IS NULL, pg.vencimento ASC, pg.numero_parcela ASC, pg.id ASC
    LIMIT 500
  `);

  return rows;
}

function pagamentosDetalheSql(whereSql = "1 = 1") {
  return `
    SELECT
      pg.*,
      c.codigo AS contrato_codigo,
      c.status AS contrato_status,
      c.data_inicio,
      c.data_fim,
      i.titulo AS imovel,
      i.endereco,
      i.numero,
      i.bairro,
      i.cidade,
      i.estado,
      i.valor AS valor_aluguel,
      (
        SELECT CONCAT('/uploads/imoveis/', i.id, '/', img.arquivo)
        FROM imoveis_imagens img
        WHERE img.imovel_id = i.id
        ORDER BY img.principal DESC, img.id ASC
        LIMIT 1
      ) AS imagem_principal_url,
      ul.nome AS locatario,
      ul.email AS locatario_email,
      l.usuario_id AS locatario_usuario_id,
      up.nome AS proprietario,
      p.usuario_id AS proprietario_usuario_id
    FROM pagamentos pg
    LEFT JOIN contratos c
      ON c.id = pg.contrato_id
    LEFT JOIN imoveis i
      ON i.id = COALESCE(pg.imovel_id, c.id_imovel)
    LEFT JOIN locatarios l
      ON l.id = COALESCE(pg.locatario_id, c.id_locatario)
    LEFT JOIN usuarios ul
      ON ul.id = l.usuario_id
    LEFT JOIN proprietarios p
      ON p.id = COALESCE(pg.proprietario_id, c.id_proprietario)
    LEFT JOIN usuarios up
      ON up.id = p.usuario_id
    WHERE ${whereSql}
  `;
}

async function buscarDetalhePorId(id) {
  await ensurePagamentosSchema();

  const [rows] = await db.execute(
    `${pagamentosDetalheSql("pg.id = ?")} LIMIT 1`,
    [id],
  );

  return rows[0];
}

async function listarPorContrato(contratoId) {
  await ensurePagamentosSchema();

  const [rows] = await db.execute(
    `${pagamentosDetalheSql("pg.contrato_id = ?")} ORDER BY pg.id DESC`,
    [contratoId],
  );

  return rows;
}

async function listarMeusPorUsuario(usuarioId) {
  await ensurePagamentosSchema();

  const [rows] = await db.execute(
    `
    ${pagamentosDetalheSql("pg.usuario_id = ? OR l.usuario_id = ?")}
    ORDER BY pg.vencimento IS NULL, pg.vencimento ASC, pg.id DESC
    `,
    [usuarioId, usuarioId],
  );

  return rows;
}

async function listarMensalidadesPorLocatarioUsuario(usuarioId) {
  await ensurePagamentosSchema();

  const [rows] = await db.execute(
    `
    ${pagamentosDetalheSql("l.usuario_id = ?")}
    ORDER BY pg.vencimento IS NULL, pg.vencimento ASC, pg.numero_parcela ASC, pg.id ASC
    `,
    [usuarioId],
  );

  return rows;
}

async function listarRecebimentosPorProprietarioUsuario(usuarioId) {
  await ensurePagamentosSchema();

  const [rows] = await db.execute(
    `
    ${pagamentosDetalheSql("p.usuario_id = ?")}
    ORDER BY pg.vencimento IS NULL, pg.vencimento ASC, pg.id DESC
    `,
    [usuarioId],
  );

  return rows;
}

async function buscarStatusAluguelImovelParaUsuario(imovelId, usuarioId) {
  await ensurePagamentosSchema();

  const [[imovel]] = await db.execute(
    `
    SELECT
      i.id,
      i.status,
      i.valor,
      i.titulo,
      p.usuario_id AS proprietario_usuario_id
    FROM imoveis i
    INNER JOIN proprietarios p
      ON p.id = i.proprietario_id
    WHERE i.id = ?
    LIMIT 1
    `,
    [imovelId],
  );

  if (!imovel) return null;

  const [[locatario]] = await db.execute(
    "SELECT id FROM locatarios WHERE usuario_id = ? ORDER BY id ASC LIMIT 1",
    [usuarioId],
  );

  let contratoPagamento = null;

  if (locatario) {
    const [rows] = await db.execute(
      `
      SELECT
        c.id AS contrato_id,
        c.status AS contrato_status,
        pg.id AS pagamento_id,
        pg.status AS pagamento_status,
        pg.referencia_mes,
        pg.numero_parcela,
        pg.vencimento,
        pg.mercado_pago_preference_id,
        pg.checkout_url,
        pg.sandbox_checkout_url,
        pg.valor_total,
        pg.valor_comissao,
        pg.valor_proprietario
      FROM contratos c
      LEFT JOIN pagamentos pg
        ON pg.contrato_id = c.id
       AND pg.usuario_id = ?
      WHERE c.id_imovel = ?
        AND c.id_locatario = ?
      ORDER BY
        c.id DESC,
        CASE
          WHEN pg.status IN ('pending', 'in_process', 'pendente') THEN 0
          WHEN pg.status IN ('rejected', 'cancelled', 'canceled') THEN 1
          ELSE 2
        END,
        pg.vencimento IS NULL,
        pg.vencimento ASC,
        pg.numero_parcela ASC,
        pg.id ASC
      LIMIT 1
      `,
      [usuarioId, imovelId, locatario.id],
    );

    contratoPagamento = rows[0] || null;
  }

  const [[contratoAtivoOutro]] = await db.execute(
    `
    SELECT c.id
    FROM contratos c
    LEFT JOIN locatarios l
      ON l.id = c.id_locatario
    WHERE c.id_imovel = ?
      AND c.status = 'ativo'
      AND (l.usuario_id IS NULL OR l.usuario_id <> ?)
    LIMIT 1
    `,
    [imovelId, usuarioId],
  );

  return {
    ...imovel,
    ...(contratoPagamento || {}),
    possui_contrato_ativo_outro_usuario: Boolean(contratoAtivoOutro),
  };
}

async function resumoAdminFinanceiro() {
  await ensurePagamentosSchema();

  const [[totais]] = await db.execute(`
    SELECT
      COALESCE(SUM(CASE WHEN status = 'approved' THEN valor_total ELSE 0 END), 0) AS valor_bruto_processado,
      COALESCE(SUM(CASE WHEN status = 'approved' THEN valor_comissao ELSE 0 END), 0) AS receita_plataforma,
      COALESCE(SUM(CASE WHEN status = 'approved' THEN valor_comissao ELSE 0 END), 0) AS comissoes_primeiro_pagamento,
      COALESCE(SUM(CASE WHEN status = 'approved' THEN valor_proprietario ELSE 0 END), 0) AS valor_previsto_proprietarios,
      COALESCE(SUM(CASE WHEN status = 'refunded' THEN valor_total ELSE 0 END), 0) AS reembolsos,
      COALESCE(SUM(CASE WHEN status = 'charged_back' THEN valor_total ELSE 0 END), 0) AS chargebacks,
      SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS pagamentos_aprovados,
      SUM(CASE WHEN status IN ('pending', 'in_process') THEN 1 ELSE 0 END) AS pagamentos_pendentes,
      SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS pagamentos_rejeitados
    FROM pagamentos
  `);

  const [porStatus] = await db.execute(`
    SELECT status, COUNT(*) AS total, COALESCE(SUM(valor_total), 0) AS valor
    FROM pagamentos
    GROUP BY status
    ORDER BY total DESC
  `);

  const [porMes] = await db.execute(`
    SELECT
      DATE_FORMAT(COALESCE(pago_em, criado_em), '%Y-%m') AS mes,
      COALESCE(SUM(CASE WHEN status = 'approved' THEN valor_total ELSE 0 END), 0) AS valor_aprovado,
      COALESCE(SUM(CASE WHEN status = 'approved' THEN valor_comissao ELSE 0 END), 0) AS comissao
    FROM pagamentos
    GROUP BY DATE_FORMAT(COALESCE(pago_em, criado_em), '%Y-%m')
    ORDER BY mes DESC
    LIMIT 12
  `);

  const [[inadimplencia]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM pagamentos
    WHERE status IN ('pending', 'in_process')
      AND vencimento IS NOT NULL
      AND vencimento < CURDATE()
  `);

  return {
    ...totais,
    contratos_inadimplentes: Number(inadimplencia.total || 0),
    por_status: porStatus,
    por_mes: porMes.reverse(),
  };
}

async function resumoLocatarioFinanceiro(usuarioId) {
  await ensurePagamentosSchema();

  const [[locatario]] = await db.execute(
    "SELECT id FROM locatarios WHERE usuario_id = ? LIMIT 1",
    [usuarioId],
  );

  if (!locatario) {
    return {
      locatario_id: null,
      proximo_pagamento: null,
      total_pago: 0,
      pagamentos_pendentes: 0,
      pagamentos_atrasados: 0,
      contratos_ativos: 0,
      historico: [],
    };
  }

  const [[totais]] = await db.execute(
    `
    SELECT
      SUM(CASE WHEN pg.status = 'approved' THEN pg.valor_total ELSE 0 END) AS total_pago,
      SUM(CASE WHEN pg.status IN ('pending', 'in_process') THEN 1 ELSE 0 END) AS pagamentos_pendentes,
      SUM(CASE WHEN pg.status IN ('pending', 'in_process') AND pg.vencimento < CURDATE() THEN 1 ELSE 0 END) AS pagamentos_atrasados
    FROM pagamentos pg
    WHERE pg.locatario_id = ?
    `,
    [locatario.id],
  );

  const [[contratosAtivos]] = await db.execute(
    "SELECT COUNT(*) AS total FROM contratos WHERE id_locatario = ? AND status = 'ativo'",
    [locatario.id],
  );

  const [proximos] = await db.execute(
    `
    ${pagamentosDetalheSql("pg.locatario_id = ? AND pg.status IN ('pending', 'in_process')")}
    ORDER BY pg.vencimento IS NULL, pg.vencimento ASC, pg.id DESC
    LIMIT 1
    `,
    [locatario.id],
  );
  let proximoPagamento = proximos[0] || null;

  if (!proximoPagamento) {
    const [contratosPendentes] = await db.execute(
      `
      SELECT
        c.id AS contrato_id,
        c.codigo AS contrato_codigo,
        c.data_inicio AS vencimento,
        c.status AS contrato_status,
        i.titulo AS imovel,
        i.valor AS valor_total,
        'aguardando_pagamento' AS status,
        'primeiro_aluguel' AS tipo_pagamento
      FROM contratos c
      LEFT JOIN imoveis i
        ON i.id = c.id_imovel
      WHERE c.id_locatario = ?
        AND c.status = 'ativo'
      ORDER BY c.data_inicio ASC, c.id DESC
      LIMIT 1
      `,
      [locatario.id],
    );

    proximoPagamento = contratosPendentes[0] || null;
  }

  const historico = await listarMeusPorUsuario(usuarioId);

  return {
    locatario_id: locatario.id,
    proximo_pagamento: proximoPagamento,
    total_pago: Number(totais.total_pago || 0),
    pagamentos_pendentes: Number(totais.pagamentos_pendentes || 0),
    pagamentos_atrasados: Number(totais.pagamentos_atrasados || 0),
    contratos_ativos: Number(contratosAtivos.total || 0),
    historico,
  };
}

async function resumoProprietarioFinanceiro(usuarioId) {
  await ensurePagamentosSchema();

  const [[proprietario]] = await db.execute(
    "SELECT id FROM proprietarios WHERE usuario_id = ? LIMIT 1",
    [usuarioId],
  );

  if (!proprietario) {
    return null;
  }

  const [[totais]] = await db.execute(
    `
    SELECT
      COALESCE(SUM(CASE WHEN status IN ('pending', 'in_process') THEN valor_proprietario ELSE 0 END), 0) AS total_a_receber,
      COALESCE(SUM(CASE WHEN status = 'approved' THEN valor_proprietario ELSE 0 END), 0) AS total_recebido,
      COALESCE(SUM(CASE WHEN valor_comissao > 0 THEN valor_comissao ELSE 0 END), 0) AS comissao_inicial_descontada,
      SUM(CASE WHEN status IN ('pending', 'in_process') THEN 1 ELSE 0 END) AS pagamentos_pendentes,
      SUM(CASE WHEN status IN ('pending', 'in_process') AND vencimento < CURDATE() THEN 1 ELSE 0 END) AS inadimplencia
    FROM pagamentos
    WHERE proprietario_id = ?
    `,
    [proprietario.id],
  );

  const [[contratosAtivos]] = await db.execute(
    "SELECT COUNT(*) AS total FROM contratos WHERE id_proprietario = ? AND status = 'ativo'",
    [proprietario.id],
  );

  const [porMes] = await db.execute(
    `
    SELECT
      DATE_FORMAT(COALESCE(pago_em, criado_em), '%Y-%m') AS mes,
      COALESCE(SUM(CASE WHEN status = 'approved' THEN valor_proprietario ELSE 0 END), 0) AS recebido
    FROM pagamentos
    WHERE proprietario_id = ?
    GROUP BY DATE_FORMAT(COALESCE(pago_em, criado_em), '%Y-%m')
    ORDER BY mes DESC
    LIMIT 12
    `,
    [proprietario.id],
  );

  const [porImovel] = await db.execute(
    `
    SELECT
      i.id,
      i.titulo,
      COALESCE(SUM(CASE WHEN pg.status = 'approved' THEN pg.valor_proprietario ELSE 0 END), 0) AS recebido
    FROM imoveis i
    LEFT JOIN pagamentos pg
      ON pg.imovel_id = i.id
    WHERE i.proprietario_id = ?
    GROUP BY i.id, i.titulo
    ORDER BY recebido DESC, i.titulo ASC
    LIMIT 12
    `,
    [proprietario.id],
  );

  return {
    proprietario_id: proprietario.id,
    total_a_receber: Number(totais.total_a_receber || 0),
    total_recebido: Number(totais.total_recebido || 0),
    proximos_recebimentos: Number(totais.pagamentos_pendentes || 0),
    pagamentos_pendentes: Number(totais.pagamentos_pendentes || 0),
    contratos_ativos: Number(contratosAtivos.total || 0),
    receita_mensal: porMes.length ? Number(porMes[0].recebido || 0) : 0,
    comissao_inicial_descontada: Number(totais.comissao_inicial_descontada || 0),
    inadimplencia: Number(totais.inadimplencia || 0),
    por_mes: porMes.reverse(),
    por_imovel: porImovel,
  };
}

async function processarPagamentoOficial(payment) {
  await ensurePagamentosSchema();

  const paymentId = String(payment?.id || "");
  const externalReference = String(payment?.external_reference || "");
  const status = normalizarStatusMercadoPago(payment?.status);
  const statusDetail = payment?.status_detail || null;
  const formaPagamento =
    payment?.payment_method_id || payment?.payment_type_id || null;
  const aprovado = status === "approved";
  const pagoEm =
    payment?.date_approved || payment?.date_last_updated || new Date();
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    let pagamento = externalReference
      ? await buscarPorExternalReference(externalReference, connection)
      : null;

    if (!pagamento && paymentId) {
      pagamento = await buscarPorMercadoPagoPaymentId(paymentId, connection);
    }

    if (!pagamento) {
      await connection.rollback();
      return null;
    }

    const [[lockedPagamento]] = await connection.execute(
      "SELECT * FROM pagamentos WHERE id = ? FOR UPDATE",
      [pagamento.id],
    );

    if (!lockedPagamento) {
      await connection.rollback();
      return null;
    }

    if (
      payment?.transaction_amount !== undefined &&
      arredondarCentavos(payment.transaction_amount) !==
        arredondarCentavos(lockedPagamento.valor_total || lockedPagamento.valor)
    ) {
      const error = new Error("Valor oficial do pagamento nao corresponde ao registro interno.");
      error.status = 403;
      throw error;
    }

    if (payment?.currency_id && String(payment.currency_id).toUpperCase() !== "BRL") {
      const error = new Error("Moeda oficial do pagamento nao corresponde ao registro interno.");
      error.status = 403;
      throw error;
    }

    validarMetadataPagamentoOficial(payment, lockedPagamento);

    const [[contrato]] = await connection.execute(
      "SELECT * FROM contratos WHERE id = ? FOR UPDATE",
      [lockedPagamento.contrato_id],
    );

    await connection.execute(
      `
      UPDATE pagamentos
      SET
        mercado_pago_payment_id = ?,
        mercado_pago_id = ?,
        status = ?,
        status_detail = ?,
        forma_pagamento = ?,
        metodo = COALESCE(?, metodo),
        pago_em = CASE WHEN ? THEN COALESCE(pago_em, ?) ELSE pago_em END
      WHERE id = ?
      `,
      [
        paymentId || null,
        paymentId || null,
        status,
        statusDetail,
        formaPagamento,
        formaPagamento,
        aprovado ? 1 : 0,
        aprovado ? new Date(pagoEm) : null,
        lockedPagamento.id,
      ],
    );

    if (aprovado && contrato && Number(lockedPagamento.valor_comissao || 0) > 0) {
      const [[contratoAtivoOutro]] = await connection.execute(
        `
        SELECT id
        FROM contratos
        WHERE id_imovel = ?
          AND id <> ?
          AND status = 'ativo'
        LIMIT 1
        FOR UPDATE
        `,
        [contrato.id_imovel, contrato.id],
      );

      await connection.execute(
        "SELECT id FROM imoveis WHERE id = ? FOR UPDATE",
        [contrato.id_imovel],
      );

      if (!contratoAtivoOutro) {
        const dataPagamento = new Date(pagoEm);
        const deveMarcarComissao =
          !Number(contrato.comissao_primeiro_pagamento_cobrada) &&
          Number(lockedPagamento.valor_comissao || 0) > 0;

        await connection.execute(
          `
          UPDATE contratos
          SET
            status = CASE
              WHEN status IN ('aguardando_pagamento', 'ativo') THEN 'ativo'
              ELSE status
            END,
            comissao_primeiro_pagamento_cobrada = CASE
              WHEN ? THEN 1
              ELSE comissao_primeiro_pagamento_cobrada
            END,
            data_comissao_primeiro_pagamento = CASE
              WHEN ? THEN COALESCE(data_comissao_primeiro_pagamento, ?)
              ELSE data_comissao_primeiro_pagamento
            END
          WHERE id = ?
          `,
          [
            deveMarcarComissao ? 1 : 0,
            deveMarcarComissao ? 1 : 0,
            deveMarcarComissao ? dataPagamento : null,
            contrato.id,
          ],
        );

        await connection.execute(
          "UPDATE imoveis SET status = 'Alugado' WHERE id = ?",
          [contrato.id_imovel],
        );

        if (lockedPagamento.usuario_id) {
          await connection.execute(
            `
            INSERT INTO locatarios (usuario_id)
            SELECT ?
            WHERE NOT EXISTS (
              SELECT 1
              FROM locatarios
              WHERE usuario_id = ?
              LIMIT 1
            )
            `,
            [lockedPagamento.usuario_id, lockedPagamento.usuario_id],
          );
        }
      }
    }

    await connection.commit();

    return buscarPorId(lockedPagamento.id);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function withPaymentTransaction(handler) {
  await ensurePagamentosSchema();

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const result = await handler(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  atualizarPreferencia,
  buscarContratoParaPagamento,
  buscarContratoParaPagamentoComLock,
  buscarMensalidadeParaPreferenciaComLock,
  buscarPagamentoPorContratoReferenciaComLock,
  buscarDetalhePorId,
  buscarPorId,
  buscarPorPreferenceId,
  buscarProximaMensalidadeCobravelComLock,
  buscarStatusAluguelImovelParaUsuario,
  criarPagamento,
  ensurePagamentosSchema,
  existePrimeiroPagamentoComissaoAprovado,
  listarContratosGeraveisTodos,
  listarContratosGeraveisPorLocatarioUsuario,
  listarContratosGeraveisPorProprietarioUsuario,
  listarMensalidadesExistentesPorContrato,
  listarMensalidadesPorLocatarioUsuario,
  listarMensalidadesTodas,
  listarMeusPorUsuario,
  listarPorContrato,
  listarRecebimentosPorProprietarioUsuario,
  listarTodos,
  obterPagamentoParaUsuario,
  obterPagamentoRetorno,
  prepararPagamentoParaPreferencia,
  prepararContratoPorImovelParaPagamentoComLock,
  processarPagamentoOficial,
  resumoAdminFinanceiro,
  resumoLocatarioFinanceiro,
  resumoProprietarioFinanceiro,
  withPaymentTransaction,
};
