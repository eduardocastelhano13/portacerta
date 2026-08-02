const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const db = require("../config/database");
const { obterBcryptRounds, normalizarEmail } = require("../utils/security");
const privacidadeRepository = require("./privacidade.repository");
const { TERMOS_VERSION } = require("../config/lgpd");
const logger = require("../utils/logger");

const HASH_SENTINELA =
  "$2b$10$CwTycUXWue0Thq9StjUM0uJ8wK5NwYJ8nY6M3UexJzZJwJQZgYdqK";

let configuracoesTableReady = false;
let fotoPerfilColumnReady = false;

function gerarToken(usuario) {
  return jwt.sign(
    {
      id: usuario.id,
      perfil: usuario.perfil,
    },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    },
  );
}

function montarUsuarioSessao(usuario, consentimentoAtual = null) {
  const termosAtualizados =
    Boolean(consentimentoAtual) &&
    Number(usuario.aceitou_termos || 0) === 1 &&
    String(usuario.versao_termos || "") === TERMOS_VERSION;

  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    perfil: usuario.perfil,
    foto_url: usuario.foto_url,
    termos_atualizados: termosAtualizados,
    termos_pendentes: !termosAtualizados,
    versao_termos: usuario.versao_termos || null,
  };
}

function montarSessao(
  usuario,
  mensagem = "Login realizado com sucesso!",
  consentimentoAtual = null,
) {
  return {
    sucesso: true,
    mensagem,
    token: gerarToken(usuario),
    usuario: montarUsuarioSessao(usuario, consentimentoAtual),
  };
}

async function ensureFotoPerfilColumn() {
  if (fotoPerfilColumnReady) return;

  const [columns] = await db.execute(`
    SHOW COLUMNS FROM usuarios LIKE 'foto_url'
  `);

  if (!columns.length) {
    await db.execute(`
      ALTER TABLE usuarios
      ADD COLUMN foto_url VARCHAR(255) NULL
    `);
  }

  fotoPerfilColumnReady = true;
}

async function ensureConfiguracoesTable() {
  if (configuracoesTableReady) return;

  await db.execute(`
    CREATE TABLE IF NOT EXISTS usuario_configuracoes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      usuario_id INT NOT NULL UNIQUE,
      notificacoes TINYINT(1) NOT NULL DEFAULT 1,
      whatsapp TINYINT(1) NOT NULL DEFAULT 0,
      email TINYINT(1) NOT NULL DEFAULT 1,
      autenticacao_duas_etapas TINYINT(1) NOT NULL DEFAULT 0,
      marketing TINYINT(1) NOT NULL DEFAULT 0,
      criado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_usuario_configuracoes_usuario
        FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
        ON DELETE CASCADE
    )
  `);

  const [columns] = await db.execute(`
    SHOW COLUMNS FROM usuario_configuracoes LIKE 'marketing'
  `);

  if (!columns.length) {
    await db.execute(`
      ALTER TABLE usuario_configuracoes
      ADD COLUMN marketing TINYINT(1) NOT NULL DEFAULT 0
    `);
  }

  configuracoesTableReady = true;
}

async function cadastrar(usuario) {
  await privacidadeRepository.ensurePrivacidadeSchema();

  const senhaCriptografada = await bcrypt.hash(
    usuario.senha,
    obterBcryptRounds(),
  );

  const sql = `
    INSERT INTO usuarios
    (
      nome,
      email,
      senha,
      telefone,
      cpf,
      perfil,
      aceitou_termos,
      data_aceite,
      ip_aceite,
      versao_termos,
      user_agent_aceite,
      aceitou_marketing,
      data_aceite_marketing
    )
    VALUES (?,?,?,?,?,?,?,NOW(),?,?,?,?,?)
  `;

  const [resultado] = await db.execute(sql, [
    usuario.nome,
    usuario.email,
    senhaCriptografada,
    usuario.telefone,
    usuario.cpf,
    usuario.perfil,
    usuario.aceitou_termos ? 1 : 0,
    usuario.ip_aceite || null,
    usuario.versao_termos || TERMOS_VERSION,
    usuario.user_agent_aceite || null,
    usuario.aceitou_marketing ? 1 : 0,
    usuario.aceitou_marketing ? new Date() : null,
  ]);

  return {
    sucesso: true,
    mensagem: "Conta cadastrada com sucesso!",
    id: resultado.insertId,
  };
}

async function login(dados) {
  await ensureFotoPerfilColumn();
  await privacidadeRepository.ensurePrivacidadeSchema();

  const email = normalizarEmail(dados.email);

  const [usuarios] = await db.execute(
    `
    SELECT *
    FROM usuarios
    WHERE LOWER(email) = LOWER(?)
    `,
    [email],
  );

  if (usuarios.length === 0) {
    await bcrypt.compare(String(dados.senha || ""), HASH_SENTINELA);
    throw new Error("E-mail ou senha inválidos.");
  }

  const usuario = usuarios[0];

  if (Number(usuario.conta_excluida || 0) === 1) {
    await bcrypt.compare(String(dados.senha || ""), HASH_SENTINELA);
    throw new Error("E-mail ou senha invalidos.");
  }

  if (!usuario.senha) {
    await bcrypt.compare(String(dados.senha || ""), HASH_SENTINELA);
    throw new Error("E-mail ou senha invalidos.");
  }

  const senhaCorreta = await bcrypt.compare(dados.senha, usuario.senha);

  if (!senhaCorreta) {
    throw new Error("E-mail ou senha inválidos.");
  }

  await db.execute("UPDATE usuarios SET ultimo_login = NOW() WHERE id = ?", [
    usuario.id,
  ]);

  const consentimentoAtual =
    await privacidadeRepository.buscarConsentimentoAtual(usuario.id);

  return montarSessao(usuario, undefined, consentimentoAtual);
}

async function listarTodos() {
  await ensureFotoPerfilColumn();
  await privacidadeRepository.ensurePrivacidadeSchema();

  const [usuarios] = await db.execute(`
    SELECT
      id,
      nome,
      email,
      telefone,
      cpf,
      perfil,
      foto_url,
      aceitou_termos,
      data_aceite,
      versao_termos,
      aceitou_marketing,
      conta_excluida
    FROM usuarios
    WHERE COALESCE(conta_excluida, 0) = 0
    ORDER BY id DESC
  `);

  return usuarios;
}

async function buscarPorId(id) {
  await ensureFotoPerfilColumn();
  await privacidadeRepository.ensurePrivacidadeSchema();

  const [usuarios] = await db.execute(
    `
    SELECT
      id,
      nome,
      email,
      telefone,
      cpf,
      perfil,
      foto_url,
      aceitou_termos,
      data_aceite,
      versao_termos,
      aceitou_marketing,
      conta_excluida
    FROM usuarios
    WHERE id = ?
      AND COALESCE(conta_excluida, 0) = 0
    `,
    [id],
  );

  return usuarios[0];
}

async function buscarComSenhaPorId(id) {
  await ensureFotoPerfilColumn();
  await privacidadeRepository.ensurePrivacidadeSchema();

  const [usuarios] = await db.execute(
    `
    SELECT *
    FROM usuarios
    WHERE id = ?
    `,
    [id],
  );

  return usuarios[0];
}

async function buscarPorEmail(email) {
  await ensureFotoPerfilColumn();

  const [usuarios] = await db.execute(
    `
    SELECT
      id,
      nome,
      email,
      perfil,
      foto_url
    FROM usuarios
    WHERE LOWER(email) = LOWER(?)
      AND COALESCE(conta_excluida, 0) = 0
    LIMIT 1
    `,
    [email],
  );

  return usuarios[0];
}

async function atualizarMeuPerfil(id, usuario) {
  await ensureFotoPerfilColumn();

  await db.execute(
    `
    UPDATE usuarios
    SET
      nome = ?,
      email = ?,
      telefone = ?,
      cpf = ?
    WHERE id = ?
    `,
    [usuario.nome, usuario.email, usuario.telefone, usuario.cpf, id],
  );

  return {
    sucesso: true,
    mensagem: "Perfil atualizado com sucesso!",
  };
}

async function atualizarFotoPerfil(id, fotoUrl) {
  await ensureFotoPerfilColumn();

  await db.execute(
    `
    UPDATE usuarios
    SET foto_url = ?
    WHERE id = ?
    `,
    [fotoUrl, id],
  );

  return {
    sucesso: true,
    mensagem: "Foto de perfil atualizada com sucesso!",
    foto_url: fotoUrl,
  };
}

async function alterarSenha(id, senhaCriptografada) {
  await db.execute(
    `
    UPDATE usuarios
    SET senha = ?
    WHERE id = ?
    `,
    [senhaCriptografada, id],
  );

  return {
    sucesso: true,
    mensagem: "Senha atualizada com sucesso!",
  };
}

async function alterarSenhaComConexao(connection, id, senhaCriptografada) {
  await connection.execute(
    `
    UPDATE usuarios
    SET senha = ?
    WHERE id = ?
    `,
    [senhaCriptografada, id],
  );

  return {
    sucesso: true,
    mensagem: "Senha atualizada com sucesso!",
  };
}

async function buscarConfiguracoes(usuarioId) {
  await ensureConfiguracoesTable();

  const [rows] = await db.execute(
    `
    SELECT
      notificacoes,
      whatsapp,
      email,
      autenticacao_duas_etapas,
      marketing
    FROM usuario_configuracoes
    WHERE usuario_id = ?
    `,
    [usuarioId],
  );

  if (rows[0]) {
    return {
      notificacoes: Boolean(rows[0].notificacoes),
      whatsapp: Boolean(rows[0].whatsapp),
      email: Boolean(rows[0].email),
      autenticacao_duas_etapas: Boolean(rows[0].autenticacao_duas_etapas),
      marketing: Boolean(rows[0].marketing),
    };
  }

  logger.warn("Configuracao ausente.", {
    tabela: "usuario_configuracoes",
    usuarioId,
  });

  await salvarConfiguracoes(usuarioId, {
    notificacoes: true,
    whatsapp: false,
    email: true,
    autenticacao_duas_etapas: false,
    marketing: false,
  });

  return await buscarConfiguracoes(usuarioId);
}

async function salvarConfiguracoes(usuarioId, configuracoes) {
  await ensureConfiguracoesTable();

  await db.execute(
    `
    INSERT INTO usuario_configuracoes
      (usuario_id, notificacoes, whatsapp, email, autenticacao_duas_etapas, marketing)
    VALUES (?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      notificacoes = VALUES(notificacoes),
      whatsapp = VALUES(whatsapp),
      email = VALUES(email),
      autenticacao_duas_etapas = VALUES(autenticacao_duas_etapas),
      marketing = VALUES(marketing)
    `,
    [
      usuarioId,
      configuracoes.notificacoes ?1 : 0,
      configuracoes.whatsapp ?1 : 0,
      configuracoes.email ?1 : 0,
      configuracoes.autenticacao_duas_etapas ?1 : 0,
      configuracoes.marketing ?1 : 0,
    ],
  );

  return {
    sucesso: true,
    mensagem: "Configurações salvas com sucesso!",
  };
}

async function atualizar(id, usuario) {
  await ensureFotoPerfilColumn();

  await db.execute(
    `
    UPDATE usuarios
    SET
      nome = ?,
      email = ?,
      telefone = ?,
      cpf = ?,
      perfil = ?
    WHERE id = ?
    `,
    [
      usuario.nome,
      usuario.email,
      usuario.telefone,
      usuario.cpf,
      usuario.perfil,
      id,
    ],
  );

  return {
    sucesso: true,
    mensagem: "Usuário atualizado com sucesso!",
  };
}

async function excluir(id) {
  const resultado = await privacidadeRepository.anonimizarConta(id);

  return {
    sucesso: true,
    ja_excluida: Boolean(resultado.jaExcluida),
    mensagem: "Usuário excluído com sucesso!",
  };
}

module.exports = {
  cadastrar,
  login,
  listarTodos,
  buscarPorId,
  buscarComSenhaPorId,
  buscarPorEmail,
  atualizarMeuPerfil,
  atualizarFotoPerfil,
  alterarSenha,
  alterarSenhaComConexao,
  buscarConfiguracoes,
  salvarConfiguracoes,
  atualizar,
  excluir,
};
