const db = require("../config/database");

let configuracoesTableReady = false;

async function ensureConfiguracoesTable() {
  if (configuracoesTableReady) return;

  await db.execute(`
    CREATE TABLE IF NOT EXISTS sistema_configuracoes (
      id INT PRIMARY KEY DEFAULT 1,
      mp_public_key VARCHAR(255) NULL,
      mp_access_token TEXT NULL,
      mp_ambiente VARCHAR(20) NOT NULL DEFAULT 'production',
      mp_webhook VARCHAR(500) NULL,
      notificacoes TINYINT(1) NOT NULL DEFAULT 1,
      email TINYINT(1) NOT NULL DEFAULT 1,
      whatsapp TINYINT(1) NOT NULL DEFAULT 0,
      push TINYINT(1) NOT NULL DEFAULT 1,
      resumo_semanal TINYINT(1) NOT NULL DEFAULT 1,
      autenticacao_duas_etapas TINYINT(1) NOT NULL DEFAULT 0,
      atualizado_por INT NULL,
      atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    INSERT IGNORE INTO sistema_configuracoes (id)
    VALUES (1)
  `);

  configuracoesTableReady = true;
}

function normalizarConfiguracoes(row) {
  return {
    mercado_pago: {
      public_key: process.env.MP_PUBLIC_KEY || row.mp_public_key || "",
      ambiente: process.env.MP_ENVIRONMENT || row.mp_ambiente || "production",
      webhook:
        row.mp_webhook ||
        (process.env.BACKEND_URL
          ? `${process.env.BACKEND_URL.replace(/\/$/, "")}/api/pagamentos/mercado-pago/webhook`
          : ""),
    },
    notificacoes: {
      ativo: Boolean(row.notificacoes),
      email: Boolean(row.email),
      whatsapp: Boolean(row.whatsapp),
      push: Boolean(row.push),
      resumo_semanal: Boolean(row.resumo_semanal),
    },
    seguranca: {
      autenticacao_duas_etapas: Boolean(row.autenticacao_duas_etapas),
    },
    atualizado_em: row.atualizado_em,
  };
}

async function dashboard() {
  const [[usuarios]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM usuarios
  `);

  const [[proprietarios]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM proprietarios
  `);

  const [[locatarios]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM locatarios
  `);

  const [[imoveis]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM imoveis
  `);

  const [[contratos]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM contratos
  `);

  const [[visitas]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM visitas
  `);

  const [[pagamentos]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM pagamentos
  `);

  return {
    usuarios: usuarios.total,
    proprietarios: proprietarios.total,
    locatarios: locatarios.total,
    imoveis: imoveis.total,
    contratos: contratos.total,
    visitas: visitas.total,
    pagamentos: pagamentos.total,
  };
}

async function buscarConfiguracoes() {
  await ensureConfiguracoesTable();

  const [rows] = await db.execute(`
    SELECT *
    FROM sistema_configuracoes
    WHERE id = 1
  `);

  return normalizarConfiguracoes(rows[0]);
}

async function salvarConfiguracoes(dados, usuarioId) {
  await ensureConfiguracoesTable();

  const [rows] = await db.execute(`
    SELECT *
    FROM sistema_configuracoes
    WHERE id = 1
  `);
  const atuais = rows[0] || {};
  const mercadoPago = {
    public_key: atuais.mp_public_key || "",
    ambiente: atuais.mp_ambiente || "production",
    webhook: atuais.mp_webhook || "",
    ...(dados.mercado_pago || {}),
  };
  const notificacoes = {
    ativo: Boolean(atuais.notificacoes),
    email: Boolean(atuais.email),
    whatsapp: Boolean(atuais.whatsapp),
    push: Boolean(atuais.push),
    resumo_semanal: Boolean(atuais.resumo_semanal),
    ...(dados.notificacoes || {}),
  };
  const seguranca = {
    autenticacao_duas_etapas: Boolean(atuais.autenticacao_duas_etapas),
    ...(dados.seguranca || {}),
  };

  await db.execute(
    `
    UPDATE sistema_configuracoes
    SET
      mp_public_key = ?,
      mp_access_token = ?,
      mp_ambiente = ?,
      mp_webhook = ?,
      notificacoes = ?,
      email = ?,
      whatsapp = ?,
      push = ?,
      resumo_semanal = ?,
      autenticacao_duas_etapas = ?,
      atualizado_por = ?
    WHERE id = 1
    `,
    [
      mercadoPago.public_key || null,
      null,
      mercadoPago.ambiente || "production",
      mercadoPago.webhook || null,
      notificacoes.ativo ?1 : 0,
      notificacoes.email ?1 : 0,
      notificacoes.whatsapp ?1 : 0,
      notificacoes.push ?1 : 0,
      notificacoes.resumo_semanal ?1 : 0,
      seguranca.autenticacao_duas_etapas ?1 : 0,
      usuarioId || null,
    ],
  );

  return {
    sucesso: true,
    mensagem: "Configurações administrativas salvas com sucesso!",
    configuracoes: await buscarConfiguracoes(),
  };
}

async function dashboardProprietario(usuarioId) {
  const [[proprietario]] = await db.execute(
    `
    SELECT id
    FROM proprietarios
    WHERE usuario_id = ?
    `,
    [usuarioId],
  );

  if (!proprietario) {
    throw new Error("Proprietário não encontrado.");
  }

  // 🔥 BUSCAR IMÓVEIS REAIS
  const [imoveis] = await db.execute(
    `
    SELECT 
      id,
      titulo,
      valor,
      status,
      cidade,
      bairro
    FROM imoveis
    WHERE proprietario_id = ?
    ORDER BY criado_em DESC
    `,
    [proprietario.id],
  );

  let avaliacoes = {
    avaliacaoMedia: null,
    totalAvaliacoes: 0,
  };

  try {
    const [[resumoAvaliacoes]] = await db.execute(
      `
      SELECT
        ROUND(AVG(nota), 1) AS avaliacaoMedia,
        COUNT(*) AS totalAvaliacoes
      FROM avaliacoes_proprietarios
      WHERE proprietario_id = ?
      `,
      [proprietario.id],
    );

    avaliacoes = resumoAvaliacoes || avaliacoes;
  } catch (error) {
    avaliacoes = {
      avaliacaoMedia: null,
      totalAvaliacoes: 0,
    };
  }

  return {
    totalImoveis: imoveis.length,
    proprietarioId: proprietario.id,
    avaliacaoMedia:
      avaliacoes.avaliacaoMedia === null
        ?null
        : Number(avaliacoes.avaliacaoMedia),
    totalAvaliacoes: Number(avaliacoes.totalAvaliacoes || 0),
    imoveis: imoveis,
  };
}
module.exports = {
  dashboard,
  buscarConfiguracoes,
  salvarConfiguracoes,

  dashboardProprietario,
};
