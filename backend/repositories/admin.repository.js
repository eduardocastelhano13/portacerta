const db = require("../config/database");
const logger = require("../utils/logger");

let configuracoesTableReady = false;
let usuariosColumnsCache = null;
const tableColumnsCache = new Map();

const CONFIGURACOES_PADRAO = {
  mp_public_key: "",
  mp_ambiente: "production",
  mp_webhook: "",
  notificacoes: 1,
  email: 1,
  whatsapp: 0,
  push: 1,
  resumo_semanal: 1,
  autenticacao_duas_etapas: 0,
  atualizado_em: null,
};

function criarErro(mensagem, status = 400) {
  const error = new Error(mensagem);
  error.status = status;
  return error;
}

function normalizarTexto(valor) {
  return String(valor || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

async function obterColunasUsuarios() {
  if (usuariosColumnsCache) return usuariosColumnsCache;

  const [columns] = await db.execute("SHOW COLUMNS FROM usuarios");
  usuariosColumnsCache = new Set(columns.map((column) => column.Field));

  return usuariosColumnsCache;
}

async function obterColunasTabela(tableName) {
  if (tableColumnsCache.has(tableName)) {
    return tableColumnsCache.get(tableName);
  }

  const [columns] = await db.execute(`SHOW COLUMNS FROM \`${tableName}\``);
  const result = new Set(columns.map((column) => column.Field));
  tableColumnsCache.set(tableName, result);

  return result;
}

function montarFiltrosContaAtiva(columns, alias = "") {
  const prefix = alias ? `${alias}.` : "";
  const filtros = [];

  if (columns.has("conta_excluida")) {
    filtros.push(`COALESCE(${prefix}conta_excluida, 0) = 0`);
  }

  if (columns.has("status")) {
    filtros.push(`
      LOWER(COALESCE(${prefix}status, 'ativo')) NOT IN (
        'removido',
        'removida',
        'bloqueado',
        'bloqueada',
        'inativo',
        'inativa',
        'excluido',
        'excluida',
        'suspenso',
        'suspensa'
      )
    `);
  }

  if (columns.has("ativo")) {
    filtros.push(`COALESCE(${prefix}ativo, 1) = 1`);
  }

  if (columns.has("bloqueado")) {
    filtros.push(`COALESCE(${prefix}bloqueado, 0) = 0`);
  }

  if (columns.has("removido")) {
    filtros.push(`COALESCE(${prefix}removido, 0) = 0`);
  }

  if (columns.has("inativo")) {
    filtros.push(`COALESCE(${prefix}inativo, 0) = 0`);
  }

  return filtros;
}

function montarFiltrosUsuariosDisponiveis(columns, busca, administradorId) {
  const filtros = [
    "LOWER(COALESCE(perfil, '')) <> 'admin'",
  ];
  const params = [];

  if (administradorId) {
    filtros.push("id <> ?");
    params.push(Number(administradorId));
  }

  if (columns.has("conta_excluida")) {
    filtros.push("COALESCE(conta_excluida, 0) = 0");
  }

  if (columns.has("status")) {
    filtros.push(`
      LOWER(COALESCE(status, 'ativo')) NOT IN (
        'removido',
        'removida',
        'bloqueado',
        'bloqueada',
        'inativo',
        'inativa',
        'excluido',
        'excluida',
        'suspenso',
        'suspensa'
      )
    `);
  }

  if (columns.has("ativo")) {
    filtros.push("COALESCE(ativo, 1) = 1");
  }

  if (columns.has("bloqueado")) {
    filtros.push("COALESCE(bloqueado, 0) = 0");
  }

  if (columns.has("removido")) {
    filtros.push("COALESCE(removido, 0) = 0");
  }

  if (columns.has("inativo")) {
    filtros.push("COALESCE(inativo, 0) = 0");
  }

  const buscaNormalizada = String(busca || "").trim().toLowerCase();

  if (buscaNormalizada) {
    const termo = `%${buscaNormalizada}%`;
    filtros.push(`
      (
        LOWER(COALESCE(nome, '')) LIKE ?
        OR LOWER(COALESCE(email, '')) LIKE ?
        OR COALESCE(telefone, '') LIKE ?
      )
    `);
    params.push(termo, termo, termo);
  }

  return {
    where: filtros.join(" AND "),
    params,
  };
}

function montarSelectUsuarioPromocao(columns) {
  return [
    "id",
    "nome",
    "email",
    "telefone",
    "perfil",
    columns.has("foto_url") ? "foto_url" : "NULL AS foto_url",
    columns.has("conta_excluida")
      ? "conta_excluida"
      : "0 AS conta_excluida",
    columns.has("status") ? "status" : "'ativo' AS status",
    columns.has("ativo") ? "ativo" : "1 AS ativo",
    columns.has("bloqueado") ? "bloqueado" : "0 AS bloqueado",
    columns.has("removido") ? "removido" : "0 AS removido",
    columns.has("inativo") ? "inativo" : "0 AS inativo",
  ].join(", ");
}

function usuarioEstaIndisponivel(usuario) {
  const statusIndisponiveis = new Set([
    "removido",
    "removida",
    "bloqueado",
    "bloqueada",
    "inativo",
    "inativa",
    "excluido",
    "excluida",
    "suspenso",
    "suspensa",
  ]);

  return (
    Number(usuario?.conta_excluida || 0) === 1 ||
    Number(usuario?.ativo ?? 1) === 0 ||
    Number(usuario?.bloqueado || 0) === 1 ||
    Number(usuario?.removido || 0) === 1 ||
    Number(usuario?.inativo || 0) === 1 ||
    statusIndisponiveis.has(normalizarTexto(usuario?.status))
  );
}

function montarUsuarioPublicoPromocao(usuario, perfil = usuario?.perfil) {
  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    telefone: usuario.telefone,
    foto: usuario.foto_url || null,
    perfil,
    status: usuario.status || "ativo",
  };
}

async function ensureConfiguracoesTable() {
  if (!configuracoesTableReady) {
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

    configuracoesTableReady = true;
  }

  await db.execute(`
    INSERT IGNORE INTO sistema_configuracoes (id)
    VALUES (1)
  `);
}

function normalizarConfiguracoes(row) {
  const configuracoes = {
    ...CONFIGURACOES_PADRAO,
    ...(row || {}),
  };

  return {
    mercado_pago: {
      public_key: process.env.MP_PUBLIC_KEY || configuracoes.mp_public_key || "",
      ambiente:
        process.env.MP_ENVIRONMENT || configuracoes.mp_ambiente || "production",
      webhook:
        configuracoes.mp_webhook ||
        (process.env.BACKEND_URL
          ? `${process.env.BACKEND_URL.replace(/\/$/, "")}/api/pagamentos/mercado-pago/webhook`
          : ""),
    },
    notificacoes: {
      ativo: Boolean(configuracoes.notificacoes),
      email: Boolean(configuracoes.email),
      whatsapp: Boolean(configuracoes.whatsapp),
      push: Boolean(configuracoes.push),
      resumo_semanal: Boolean(configuracoes.resumo_semanal),
    },
    seguranca: {
      autenticacao_duas_etapas: Boolean(
        configuracoes.autenticacao_duas_etapas,
      ),
    },
    atualizado_em: configuracoes.atualizado_em,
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

  if (!rows[0]) {
    logger.warn("Configuracao ausente.", {
      tabela: "sistema_configuracoes",
      id: 1,
    });
  }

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

async function listarUsuariosDisponiveisParaAdmin({
  busca = "",
  pagina = 1,
  limite = 20,
  administradorId,
} = {}) {
  const columns = await obterColunasUsuarios();
  const paginaAtual = Math.max(1, Number.parseInt(pagina, 10) || 1);
  const limiteAtual = Math.min(
    50,
    Math.max(1, Number.parseInt(limite, 10) || 20),
  );
  const offset = (paginaAtual - 1) * limiteAtual;
  const { where, params } = montarFiltrosUsuariosDisponiveis(
    columns,
    busca,
    administradorId,
  );
  const fotoSelect = columns.has("foto_url") ? "foto_url" : "NULL";
  const statusSelect = columns.has("status") ? "status" : "'ativo'";

  const [[totalRow]] = await db.execute(
    `
    SELECT COUNT(*) AS total
    FROM usuarios
    WHERE ${where}
    `,
    params,
  );

  const [usuarios] = await db.execute(
    `
    SELECT
      id,
      nome,
      email,
      telefone,
      ${fotoSelect} AS foto,
      perfil,
      ${statusSelect} AS status
    FROM usuarios
    WHERE ${where}
    ORDER BY nome ASC, id ASC
    LIMIT ? OFFSET ?
    `,
    [...params, limiteAtual, offset],
  );

  const total = Number(totalRow?.total || 0);

  return {
    usuarios,
    paginacao: {
      pagina: paginaAtual,
      limite: limiteAtual,
      total,
      total_paginas: Math.max(1, Math.ceil(total / limiteAtual)),
    },
  };
}

async function listarImoveisDisponiveisVisita({
  busca = "",
  pagina = 1,
  limite = 20,
} = {}) {
  const imoveisColumns = await obterColunasTabela("imoveis");
  const proprietariosColumns = await obterColunasTabela("proprietarios");
  const usuariosColumns = await obterColunasUsuarios();
  const paginaAtual = Math.max(1, Number.parseInt(pagina, 10) || 1);
  const limiteAtual = Math.min(
    50,
    Math.max(1, Number.parseInt(limite, 10) || 20),
  );
  const offset = (paginaAtual - 1) * limiteAtual;
  const filtros = [
    "i.proprietario_id IS NOT NULL",
    "p.id IS NOT NULL",
    "u.id IS NOT NULL",
    "LOWER(COALESCE(i.status, '')) LIKE 'dispon%'",
    ...montarFiltrosContaAtiva(imoveisColumns, "i"),
    ...montarFiltrosContaAtiva(usuariosColumns, "u"),
  ];
  const params = [];

  if (proprietariosColumns.has("status")) {
    filtros.push(`
      LOWER(COALESCE(p.status, 'ativo')) NOT IN (
        'removido',
        'removida',
        'bloqueado',
        'bloqueada',
        'inativo',
        'inativa',
        'excluido',
        'excluida',
        'suspenso',
        'suspensa'
      )
    `);
  }

  const buscaNormalizada = String(busca || "").trim().toLowerCase();

  if (buscaNormalizada) {
    const termo = `%${buscaNormalizada}%`;
    filtros.push(`
      (
        LOWER(COALESCE(i.titulo, '')) LIKE ?
        OR LOWER(COALESCE(i.endereco, '')) LIKE ?
        OR LOWER(COALESCE(i.bairro, '')) LIKE ?
        OR LOWER(COALESCE(i.cidade, '')) LIKE ?
        OR LOWER(COALESCE(i.estado, '')) LIKE ?
        OR LOWER(COALESCE(u.nome, '')) LIKE ?
      )
    `);
    params.push(termo, termo, termo, termo, termo, termo);
  }

  const where = filtros.join(" AND ");
  const [[totalRow]] = await db.execute(
    `
    SELECT COUNT(*) AS total
    FROM imoveis i
    INNER JOIN proprietarios p
      ON p.id = i.proprietario_id
    INNER JOIN usuarios u
      ON u.id = p.usuario_id
    WHERE ${where}
    `,
    params,
  );

  const [imoveis] = await db.execute(
    `
    SELECT
      i.id,
      i.titulo,
      CONCAT_WS(', ', i.endereco, i.numero, i.bairro) AS endereco,
      i.cidade,
      i.estado,
      (
        SELECT CONCAT('/uploads/imoveis/', i.id, '/', img.arquivo)
        FROM imoveis_imagens img
        WHERE img.imovel_id = i.id
        ORDER BY img.principal DESC, img.criado_em ASC, img.id ASC
        LIMIT 1
      ) AS foto,
      i.proprietario_id,
      u.nome AS proprietario_nome,
      i.status
    FROM imoveis i
    INNER JOIN proprietarios p
      ON p.id = i.proprietario_id
    INNER JOIN usuarios u
      ON u.id = p.usuario_id
    WHERE ${where}
    ORDER BY i.titulo ASC, i.id ASC
    LIMIT ? OFFSET ?
    `,
    [...params, limiteAtual, offset],
  );

  const total = Number(totalRow?.total || 0);

  return {
    imoveis: imoveis.map((imovel) => ({
      ...imovel,
      status: "disponivel",
    })),
    paginacao: {
      pagina: paginaAtual,
      limite: limiteAtual,
      total,
      total_paginas: Math.max(1, Math.ceil(total / limiteAtual)),
    },
  };
}

async function listarUsuariosDisponiveisVisita({
  busca = "",
  pagina = 1,
  limite = 20,
} = {}) {
  const columns = await obterColunasUsuarios();
  const paginaAtual = Math.max(1, Number.parseInt(pagina, 10) || 1);
  const limiteAtual = Math.min(
    50,
    Math.max(1, Number.parseInt(limite, 10) || 20),
  );
  const offset = (paginaAtual - 1) * limiteAtual;
  const filtros = [
    "LOWER(COALESCE(u.perfil, '')) <> 'admin'",
    "LOWER(COALESCE(u.perfil, '')) = 'locatario'",
    ...montarFiltrosContaAtiva(columns, "u"),
  ];
  const params = [];
  const buscaNormalizada = String(busca || "").trim().toLowerCase();

  if (buscaNormalizada) {
    const termo = `%${buscaNormalizada}%`;
    filtros.push(`
      (
        LOWER(COALESCE(u.nome, '')) LIKE ?
        OR LOWER(COALESCE(u.email, '')) LIKE ?
        OR COALESCE(u.telefone, '') LIKE ?
      )
    `);
    params.push(termo, termo, termo);
  }

  const where = filtros.join(" AND ");
  const fotoSelect = columns.has("foto_url") ? "u.foto_url" : "NULL";
  const statusSelect = columns.has("status") ? "u.status" : "'ativo'";

  const [[totalRow]] = await db.execute(
    `
    SELECT COUNT(DISTINCT u.id) AS total
    FROM usuarios u
    LEFT JOIN locatarios l
      ON l.usuario_id = u.id
    WHERE ${where}
    `,
    params,
  );

  const [usuarios] = await db.execute(
    `
    SELECT DISTINCT
      u.id,
      u.nome,
      u.email,
      u.telefone,
      ${fotoSelect} AS foto,
      u.perfil,
      ${statusSelect} AS status
    FROM usuarios u
    LEFT JOIN locatarios l
      ON l.usuario_id = u.id
    WHERE ${where}
    ORDER BY u.nome ASC, u.id ASC
    LIMIT ? OFFSET ?
    `,
    [...params, limiteAtual, offset],
  );

  const total = Number(totalRow?.total || 0);

  return {
    usuarios,
    paginacao: {
      pagina: paginaAtual,
      limite: limiteAtual,
      total,
      total_paginas: Math.max(1, Math.ceil(total / limiteAtual)),
    },
  };
}

async function buscarAdministradorComSenha(id) {
  const columns = await obterColunasUsuarios();
  const contaExcluidaSelect = columns.has("conta_excluida")
    ? "conta_excluida"
    : "0 AS conta_excluida";

  const [usuarios] = await db.execute(
    `
    SELECT
      id,
      senha,
      perfil,
      ${contaExcluidaSelect}
    FROM usuarios
    WHERE id = ?
    LIMIT 1
    `,
    [id],
  );

  return usuarios[0];
}

async function promoverUsuarioParaAdministrador({
  usuarioId,
  administradorId,
  ipOrigem,
  userAgent,
}) {
  const columns = await obterColunasUsuarios();
  const selectUsuario = montarSelectUsuarioPromocao(columns);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [usuarios] = await connection.execute(
      `
      SELECT ${selectUsuario}
      FROM usuarios
      WHERE id = ?
      LIMIT 1
      FOR UPDATE
      `,
      [usuarioId],
    );
    const usuario = usuarios[0];

    if (!usuario) {
      throw criarErro("Usuário não encontrado.", 404);
    }

    if (Number(usuario.id) === Number(administradorId)) {
      throw criarErro("Não é possível promover a própria conta.", 400);
    }

    if (String(usuario.perfil || "").trim().toLowerCase() === "admin") {
      throw criarErro("Este usuário já possui acesso administrativo.", 409);
    }

    if (usuarioEstaIndisponivel(usuario)) {
      throw criarErro("Usuário indisponível para promoção.", 400);
    }

    const camposUpdate = ["perfil = ?"];

    if (columns.has("atualizado_em")) {
      camposUpdate.push("atualizado_em = NOW()");
    }

    await connection.execute(
      `
      UPDATE usuarios
      SET ${camposUpdate.join(", ")}
      WHERE id = ?
      `,
      ["admin", usuarioId],
    );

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
        administradorId,
        usuarioId,
        "promocao_administrador",
        JSON.stringify({ perfil: usuario.perfil }),
        JSON.stringify({ perfil: "admin" }),
        ipOrigem || null,
        String(userAgent || "").slice(0, 255) || null,
      ],
    );

    await connection.commit();

    return {
      sucesso: true,
      mensagem:
        "Usuário promovido com sucesso. É necessário entrar novamente para atualizar as permissões.",
      usuario: montarUsuarioPublicoPromocao(usuario, "admin"),
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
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
  listarUsuariosDisponiveisParaAdmin,
  listarImoveisDisponiveisVisita,
  listarUsuariosDisponiveisVisita,
  buscarAdministradorComSenha,
  promoverUsuarioParaAdministrador,
  dashboardProprietario,
};
