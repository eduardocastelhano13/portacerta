const db = require("../config/database");
const { TERMOS_VERSION } = require("../config/lgpd");

// ALTERADO: "schemaReady" era um booleano simples, sem controle de
// concorrência. Quando várias requisições chegavam ao mesmo tempo (ex.: o
// painel admin dispara várias chamadas em paralelo) logo após o processo
// subir com as tabelas recém-limpas, cada requisição via "schemaReady =
// false" e disparava novamente os ALTER TABLE / CREATE TABLE, causando
// erros de coluna/índice duplicado (ex.: ER_DUP_FIELDNAME) que estouravam
// como exceção e viravam 500 no middleware de autenticação.
//
// Agora usamos uma Promise em cache: a primeira chamada inicia a
// configuração do schema, e qualquer chamada concorrente aguarda essa
// mesma Promise em vez de repetir os comandos DDL. Se a inicialização
// falhar, a Promise é descartada para que a próxima requisição tente de
// novo (auto-recuperação), em vez de deixar o processo "travado" com erro
// para sempre até um restart.
let schemaReadyPromise = null;

async function getColumns(tableName) {
  const [rows] = await db.execute(`SHOW COLUMNS FROM \`${tableName}\``);
  return new Set(rows.map((row) => row.Field));
}

async function tableExists(tableName) {
  const [[row]] = await db.execute(
    `
    SELECT COUNT(*) AS total
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
    `,
    [tableName],
  );

  return Number(row.total || 0) > 0;
}

async function ensureColumn(tableName, columns, columnName, definition) {
  if (columns.has(columnName)) return;

  await db.execute(`ALTER TABLE \`${tableName}\` ADD COLUMN ${columnName} ${definition}`);
  columns.add(columnName);
}

async function ensureInnoDb(tableName) {
  if (!(await tableExists(tableName))) return;
  await db.execute(`ALTER TABLE \`${tableName}\` ENGINE=InnoDB`);
}

async function executarSetupSchema() {
  await ensureInnoDb("usuarios");

  const usuarioColumns = await getColumns("usuarios");

  await ensureColumn(
    "usuarios",
    usuarioColumns,
    "aceitou_termos",
    "TINYINT(1) NOT NULL DEFAULT 0",
  );
  await ensureColumn(
    "usuarios",
    usuarioColumns,
    "data_aceite",
    "DATETIME NULL",
  );
  await ensureColumn(
    "usuarios",
    usuarioColumns,
    "ip_aceite",
    "VARCHAR(45) NULL",
  );
  await ensureColumn(
    "usuarios",
    usuarioColumns,
    "versao_termos",
    "VARCHAR(20) NULL",
  );
  await ensureColumn(
    "usuarios",
    usuarioColumns,
    "user_agent_aceite",
    "VARCHAR(255) NULL",
  );
  await ensureColumn(
    "usuarios",
    usuarioColumns,
    "aceitou_marketing",
    "TINYINT(1) NOT NULL DEFAULT 0",
  );
  await ensureColumn(
    "usuarios",
    usuarioColumns,
    "data_aceite_marketing",
    "DATETIME NULL",
  );
  await ensureColumn(
    "usuarios",
    usuarioColumns,
    "conta_excluida",
    "TINYINT(1) NOT NULL DEFAULT 0",
  );
  await ensureColumn(
    "usuarios",
    usuarioColumns,
    "data_exclusao",
    "DATETIME NULL",
  );

  await db.execute(`
    CREATE TABLE IF NOT EXISTS logs_privacidade (
      id INT AUTO_INCREMENT PRIMARY KEY,
      usuario_id INT NULL,
      acao VARCHAR(80) NOT NULL,
      ip VARCHAR(45) NULL,
      user_agent VARCHAR(255) NULL,
      data DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_logs_privacidade_usuario (usuario_id),
      INDEX idx_logs_privacidade_acao (acao),
      INDEX idx_logs_privacidade_data (data),
      CONSTRAINT fk_logs_privacidade_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE SET NULL
    ) ENGINE=InnoDB
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS usuario_configuracoes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      usuario_id INT NOT NULL UNIQUE,
      notificacoes TINYINT(1) NOT NULL DEFAULT 1,
      whatsapp TINYINT(1) NOT NULL DEFAULT 0,
      email TINYINT(1) NOT NULL DEFAULT 1,
      autenticacao_duas_etapas TINYINT(1) NOT NULL DEFAULT 0,
      criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_usuario_configuracoes_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB
  `);

  await ensureInnoDb("usuario_configuracoes");

  const configColumns = await getColumns("usuario_configuracoes");
  await ensureColumn(
    "usuario_configuracoes",
    configColumns,
    "marketing",
    "TINYINT(1) NOT NULL DEFAULT 0",
  );
}

// ALTERADO: função pública agora delega para uma Promise cacheada,
// garantindo que o setup do schema rode uma única vez mesmo sob
// concorrência, e se auto-recupera em caso de falha.
async function ensurePrivacidadeSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = executarSetupSchema().catch((error) => {
      schemaReadyPromise = null;
      throw error;
    });
  }

  return schemaReadyPromise;
}

async function registrarLog({ usuarioId = null, acao, ip = null, userAgent = null }) {
  await ensurePrivacidadeSchema();

  await db.execute(
    `
    INSERT INTO logs_privacidade (usuario_id, acao, ip, user_agent)
    VALUES (?, ?, ?, ?)
    `,
    [
      usuarioId || null,
      String(acao || "").trim().slice(0, 80),
      String(ip || "").slice(0, 45) || null,
      String(userAgent || "").slice(0, 255) || null,
    ],
  );
}

async function buscarTermosUsuario(usuarioId) {
  await ensurePrivacidadeSchema();

  const [rows] = await db.execute(
    `
    SELECT
      id,
      aceitou_termos,
      data_aceite,
      ip_aceite,
      versao_termos,
      user_agent_aceite,
      aceitou_marketing,
      conta_excluida
    FROM usuarios
    WHERE id = ?
    LIMIT 1
    `,
    [usuarioId],
  );

  return rows[0] || null;
}

async function usuarioPrecisaAceitarTermos(usuarioId) {
  const usuario = await buscarTermosUsuario(usuarioId);

  if (!usuario || Number(usuario.conta_excluida || 0) === 1) {
    return true;
  }

  return (
    Number(usuario.aceitou_termos || 0) !== 1 ||
    String(usuario.versao_termos || "") !== TERMOS_VERSION
  );
}

async function registrarAceite({
  usuarioId,
  ip,
  userAgent,
  aceitouMarketing = false,
}) {
  await ensurePrivacidadeSchema();

  await db.execute(
    `
    UPDATE usuarios
    SET
      aceitou_termos = 1,
      data_aceite = NOW(),
      ip_aceite = ?,
      versao_termos = ?,
      user_agent_aceite = ?,
      aceitou_marketing = ?,
      data_aceite_marketing = CASE WHEN ? = 1 THEN NOW() ELSE data_aceite_marketing END
    WHERE id = ?
    `,
    [
      String(ip || "").slice(0, 45) || null,
      TERMOS_VERSION,
      String(userAgent || "").slice(0, 255) || null,
      aceitouMarketing ? 1 : 0,
      aceitouMarketing ? 1 : 0,
      usuarioId,
    ],
  );

  await salvarMarketingConfiguracao(usuarioId, aceitouMarketing);
}

async function salvarMarketingConfiguracao(usuarioId, aceitouMarketing) {
  await ensurePrivacidadeSchema();

  await db.execute(
    `
    INSERT INTO usuario_configuracoes
      (usuario_id, notificacoes, whatsapp, email, autenticacao_duas_etapas, marketing)
    VALUES (?, 1, 0, 1, 0, ?)
    ON DUPLICATE KEY UPDATE
      marketing = VALUES(marketing)
    `,
    [usuarioId, aceitouMarketing ? 1 : 0],
  );
}

async function exportarDadosUsuario(usuarioId) {
  await ensurePrivacidadeSchema();

  const [[contaCompleta]] = await db.execute(
    "SELECT * FROM usuarios WHERE id = ? LIMIT 1",
    [usuarioId],
  );
  const conta = { ...(contaCompleta || {}) };
  delete conta.senha;
  delete conta.reset_token;
  delete conta.reset_token_hash;
  delete conta.reset_token_expires_at;

  const [imoveis] = await db.execute(
    `
    SELECT i.*
    FROM imoveis i
    INNER JOIN proprietarios p
      ON p.id = i.proprietario_id
    WHERE p.usuario_id = ?
    ORDER BY i.id DESC
    `,
    [usuarioId],
  );

  const [favoritos] = await db.execute(
    "SELECT * FROM favoritos WHERE usuario_id = ? ORDER BY id DESC",
    [usuarioId],
  );

  let avaliacoes = [];
  if (await tableExists("avaliacoes_proprietarios")) {
    [avaliacoes] = await db.execute(
      `
      SELECT *
      FROM avaliacoes_proprietarios
      WHERE avaliador_usuario_id = ?
      ORDER BY id DESC
      `,
      [usuarioId],
    );
  }

  const [visitas] = await db.execute(
    `
    SELECT DISTINCT v.*
    FROM visitas v
    LEFT JOIN locatarios l
      ON l.id = v.id_locatario
    LEFT JOIN proprietarios p
      ON p.id = v.id_proprietario
    WHERE l.usuario_id = ?
       OR p.usuario_id = ?
    ORDER BY v.id DESC
    `,
    [usuarioId, usuarioId],
  );

  const [contratos] = await db.execute(
    `
    SELECT DISTINCT c.*
    FROM contratos c
    LEFT JOIN locatarios l
      ON l.id = c.id_locatario
    LEFT JOIN proprietarios p
      ON p.id = c.id_proprietario
    WHERE l.usuario_id = ?
       OR p.usuario_id = ?
    ORDER BY c.id DESC
    `,
    [usuarioId, usuarioId],
  );

  const [pagamentos] = await db.execute(
    `
    SELECT DISTINCT pg.*
    FROM pagamentos pg
    LEFT JOIN contratos c
      ON c.id = pg.contrato_id
    LEFT JOIN locatarios l
      ON l.id = COALESCE(pg.locatario_id, c.id_locatario)
    LEFT JOIN proprietarios p
      ON p.id = COALESCE(pg.proprietario_id, c.id_proprietario)
    WHERE pg.usuario_id = ?
       OR l.usuario_id = ?
       OR p.usuario_id = ?
    ORDER BY pg.id DESC
    `,
    [usuarioId, usuarioId, usuarioId],
  );

  const [configuracoes] = await db.execute(
    "SELECT * FROM usuario_configuracoes WHERE usuario_id = ? LIMIT 1",
    [usuarioId],
  );

  return {
    gerado_em: new Date().toISOString(),
    versao_termos_atual: TERMOS_VERSION,
    dados_da_conta: conta,
    imoveis,
    favoritos,
    avaliacoes,
    visitas,
    contratos,
    pagamentos,
    configuracoes: configuracoes[0] || null,
  };
}

async function anonimizarConta(usuarioId) {
  await ensurePrivacidadeSchema();

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [[usuario]] = await connection.execute(
      "SELECT id, conta_excluida FROM usuarios WHERE id = ? FOR UPDATE",
      [usuarioId],
    );

    if (!usuario) {
      const error = new Error("Usuario nao encontrado.");
      error.status = 404;
      throw error;
    }

    if (Number(usuario.conta_excluida || 0) === 1) {
      await connection.commit();
      return { jaExcluida: true };
    }

    await connection.execute("DELETE FROM favoritos WHERE usuario_id = ?", [
      usuarioId,
    ]);

    if (await tableExists("avaliacoes_proprietarios")) {
      await connection.execute(
        `
        UPDATE avaliacoes_proprietarios
        SET comentario = NULL,
            atualizado_em = NOW()
        WHERE avaliador_usuario_id = ?
        `,
        [usuarioId],
      );
    }

    await connection.execute(
      `
      UPDATE usuario_configuracoes
      SET notificacoes = 0,
          whatsapp = 0,
          email = 0,
          autenticacao_duas_etapas = 0,
          marketing = 0
      WHERE usuario_id = ?
      `,
      [usuarioId],
    );

    const cpfAnonimo = `9${String(usuarioId).padStart(10, "0").slice(-10)}`;
    const telefoneAnonimo = "00000000000";

    await connection.execute(
      `
      UPDATE usuarios
      SET
        nome = ?,
        email = ?,
        senha = 'conta_excluida',
        telefone = ?,
        cpf = ?,
        foto_url = NULL,
        aceitou_marketing = 0,
        conta_excluida = 1,
        data_exclusao = NOW()
      WHERE id = ?
      `,
      [
        `Usuario removido #${usuarioId}`,
        `anonimizado+${usuarioId}@portacerta.local`,
        telefoneAnonimo,
        cpfAnonimo,
        usuarioId,
      ],
    );

    await connection.commit();
    return { jaExcluida: false };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function listarLogsUsuario(usuarioId) {
  await ensurePrivacidadeSchema();

  const [rows] = await db.execute(
    `
    SELECT id, acao, ip, user_agent, data
    FROM logs_privacidade
    WHERE usuario_id = ?
    ORDER BY data DESC, id DESC
    LIMIT 100
    `,
    [usuarioId],
  );

  return rows;
}

module.exports = {
  ensurePrivacidadeSchema,
  registrarLog,
  buscarTermosUsuario,
  usuarioPrecisaAceitarTermos,
  registrarAceite,
  salvarMarketingConfiguracao,
  exportarDadosUsuario,
  anonimizarConta,
  listarLogsUsuario,
};
