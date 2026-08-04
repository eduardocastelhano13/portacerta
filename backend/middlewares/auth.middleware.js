const jwt = require("jsonwebtoken");
const db = require("../config/database");
const privacidadeService = require("../services/privacidade.service");
const logger = require("../utils/logger");

const CODIGO_CONSENTIMENTO_NECESSARIO =
  "CONSENTIMENTO_PRIVACIDADE_NECESSARIO";

let usuariosColumnsCache = null;

function rotaLivreParaTermos(req) {
  const url = String(req.originalUrl || req.url || "").split("?")[0];

  return [
    "/api/privacidade/termos-status",
    "/api/privacidade/aceite",
    "/api/privacidade/exportar",
    "/api/privacidade/minha-conta",
  ].includes(url);
}

async function obterColunasUsuarios() {
  if (usuariosColumnsCache) return usuariosColumnsCache;

  const [columns] = await db.execute("SHOW COLUMNS FROM usuarios");
  usuariosColumnsCache = new Set(columns.map((column) => column.Field));

  return usuariosColumnsCache;
}

async function buscarUsuarioSessao(usuarioId) {
  const columns = await obterColunasUsuarios();
  const selects = ["id", "perfil"];

  if (columns.has("conta_excluida")) {
    selects.push("conta_excluida");
  } else {
    selects.push("0 AS conta_excluida");
  }

  if (columns.has("status")) {
    selects.push("status");
  } else {
    selects.push("'ativo' AS status");
  }

  const [usuarios] = await db.execute(
    `
    SELECT ${selects.join(", ")}
    FROM usuarios
    WHERE id = ?
    LIMIT 1
    `,
    [usuarioId],
  );

  return usuarios[0];
}

function perfilNormalizado(perfil) {
  return String(perfil || "").trim().toLowerCase();
}

function statusInativo(status) {
  return [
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
  ].includes(perfilNormalizado(status));
}

async function verificarToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      sucesso: false,
      mensagem: "Faca login para continuar.",
    });
  }

  const token = authHeader.slice(7).trim();

  if (!token) {
    return res.status(401).json({
      sucesso: false,
      mensagem: "Sessao invalida. Faca login novamente.",
    });
  }

  try {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET nao configurado.");
    }

    req.usuario = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch (error) {
    return res.status(401).json({
      sucesso: false,
      mensagem:
        error.name === "TokenExpiredError"
          ? "Sessao expirada. Faca login novamente."
          : "Sessao invalida. Faca login novamente.",
    });
  }

  try {
    const usuarioAtual = await buscarUsuarioSessao(req.usuario.id);

    if (
      !usuarioAtual ||
      Number(usuarioAtual.conta_excluida || 0) === 1 ||
      statusInativo(usuarioAtual.status)
    ) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "Conta inativa. Faca login novamente.",
      });
    }

    const perfilToken = perfilNormalizado(req.usuario.perfil);
    const perfilBanco = perfilNormalizado(usuarioAtual.perfil);

    if (!perfilToken || perfilToken !== perfilBanco) {
      return res.status(401).json({
        sucesso: false,
        mensagem:
          "Suas permissoes foram atualizadas. Faca login novamente.",
      });
    }

    req.usuario = {
      ...req.usuario,
      id: usuarioAtual.id,
      perfil: perfilBanco,
    };

    const consentimento = await privacidadeService.verificarConsentimento(
      req.usuario.id,
    );

    if (consentimento.usuarioInexistente || consentimento.contaInativa) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "Conta inativa. Faca login novamente.",
      });
    }

    if (!rotaLivreParaTermos(req) && !consentimento.aceito) {
      return res.status(428).json({
        sucesso: false,
        codigo: CODIGO_CONSENTIMENTO_NECESSARIO,
        mensagem:
          "Você precisa aceitar os Termos de Uso e a Política de Privacidade.",
      });
    }

    return next();
  } catch (error) {
    logger.error("Falha interna ao validar consentimento.", {
      message: error?.message,
      code: error?.code,
      usuarioId: req.usuario?.id,
    });

    return res.status(500).json({
      sucesso: false,
      mensagem:
        "Não foi possível validar suas configurações de privacidade.",
    });
  }
}

module.exports = verificarToken;
