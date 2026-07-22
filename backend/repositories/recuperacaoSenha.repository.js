const bcrypt = require("bcrypt");
const db = require("../config/database");

let resetPasswordColumnsReady = false;

function formatarDataMySQL(data) {
  const valor = new Date(data);
  const pad = (numero) => String(numero).padStart(2, "0");

  return [
    valor.getFullYear(),
    pad(valor.getMonth() + 1),
    pad(valor.getDate()),
  ].join("-") + " " + [
    pad(valor.getHours()),
    pad(valor.getMinutes()),
    pad(valor.getSeconds()),
  ].join(":");
}

async function colunaExiste(nome) {
  const [colunas] = await db.execute(
    `
    SELECT COLUMN_NAME
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'usuarios'
      AND COLUMN_NAME = ?
    `,
    [nome],
  );

  return colunas.length > 0;
}

async function indiceExiste(nome) {
  const [indices] = await db.execute(
    `
    SELECT INDEX_NAME
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'usuarios'
      AND INDEX_NAME = ?
    `,
    [nome],
  );

  return indices.length > 0;
}

async function ensureResetPasswordColumns() {
  if (resetPasswordColumnsReady) return;

  if (!(await colunaExiste("reset_token"))) {
    await db.execute(`
      ALTER TABLE usuarios
      ADD COLUMN reset_token VARCHAR(64) NULL
    `);
  }

  if (!(await colunaExiste("reset_token_expires"))) {
    await db.execute(`
      ALTER TABLE usuarios
      ADD COLUMN reset_token_expires DATETIME NULL
    `);
  }

  if (!(await indiceExiste("idx_usuarios_reset_token"))) {
    await db.execute(`
      ALTER TABLE usuarios
      ADD INDEX idx_usuarios_reset_token (reset_token)
    `);
  }

  resetPasswordColumnsReady = true;
}

async function limparTokensExpirados() {
  await ensureResetPasswordColumns();

  await db.execute(`
    UPDATE usuarios
    SET
      reset_token = NULL,
      reset_token_expires = NULL
    WHERE reset_token IS NOT NULL
      AND reset_token_expires IS NOT NULL
      AND reset_token_expires <= NOW()
  `);
}

async function invalidarTokensDoUsuario(usuarioId, connection = db) {
  await ensureResetPasswordColumns();

  await connection.execute(
    `
    UPDATE usuarios
    SET
      reset_token = NULL,
      reset_token_expires = NULL
    WHERE id = ?
    `,
    [usuarioId],
  );
}

async function criarTokenRecuperacao({ usuarioId, tokenHash, expiraEm }) {
  await ensureResetPasswordColumns();

  await db.execute(
    `
    UPDATE usuarios
    SET
      reset_token = ?,
      reset_token_expires = ?
    WHERE id = ?
    `,
    [tokenHash, formatarDataMySQL(expiraEm), usuarioId],
  );
}

async function buscarPorTokenHash(tokenHash, connection = db) {
  await ensureResetPasswordColumns();

  const [usuarios] = await connection.execute(
    `
    SELECT
      id,
      nome,
      email,
      reset_token,
      reset_token_expires
    FROM usuarios
    WHERE reset_token = ?
    LIMIT 1
    `,
    [tokenHash],
  );

  return usuarios[0] || null;
}

function tokenEstaValido(usuario) {
  if (!usuario?.reset_token || !usuario?.reset_token_expires) return false;
  return new Date(usuario.reset_token_expires).getTime() > Date.now();
}

async function buscarTokenValido(tokenHash) {
  await limparTokensExpirados();

  const usuario = await buscarPorTokenHash(tokenHash);
  if (!tokenEstaValido(usuario)) return null;

  return {
    usuarioId: usuario.id,
    email: usuario.email,
    nome: usuario.nome,
    expiraEm: usuario.reset_token_expires,
  };
}

async function validarToken(tokenHash) {
  return Boolean(await buscarTokenValido(tokenHash));
}

async function redefinirSenhaComToken(tokenHash, novaSenha, bcryptRounds = 10) {
  await ensureResetPasswordColumns();

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [usuarios] = await connection.execute(
      `
      SELECT
        id,
        nome,
        email,
        reset_token,
        reset_token_expires
      FROM usuarios
      WHERE reset_token = ?
      LIMIT 1
      FOR UPDATE
      `,
      [tokenHash],
    );

    const usuario = usuarios[0] || null;

    if (!usuario?.reset_token) {
      await connection.rollback();
      return { sucesso: false, motivo: "invalido" };
    }

    if (!tokenEstaValido(usuario)) {
      await invalidarTokensDoUsuario(usuario.id, connection);
      await connection.commit();
      return { sucesso: false, motivo: "expirado" };
    }

    const senhaCriptografada = await bcrypt.hash(novaSenha, bcryptRounds);

    const [resultado] = await connection.execute(
      `
      UPDATE usuarios
      SET
        senha = ?,
        reset_token = NULL,
        reset_token_expires = NULL
      WHERE id = ?
        AND reset_token = ?
      `,
      [senhaCriptografada, usuario.id, tokenHash],
    );

    if (resultado.affectedRows !== 1) {
      await connection.rollback();
      return { sucesso: false, motivo: "invalido" };
    }

    await connection.commit();
    return { sucesso: true, usuarioId: usuario.id };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  ensureResetPasswordColumns,
  limparTokensExpirados,
  invalidarTokensDoUsuario,
  criarTokenRecuperacao,
  buscarTokenValido,
  validarToken,
  redefinirSenhaComToken,
};
