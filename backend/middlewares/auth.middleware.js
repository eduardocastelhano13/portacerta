const jwt = require("jsonwebtoken");
const privacidadeService = require("../services/privacidade.service");
const logger = require("../utils/logger");

const CODIGO_CONSENTIMENTO_NECESSARIO =
  "CONSENTIMENTO_PRIVACIDADE_NECESSARIO";

function rotaLivreParaTermos(req) {
  const url = String(req.originalUrl || req.url || "").split("?")[0];

  return [
    "/api/privacidade/termos-status",
    "/api/privacidade/aceite",
    "/api/privacidade/exportar",
    "/api/privacidade/minha-conta",
  ].includes(url);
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
