const jwt = require("jsonwebtoken");
const privacidadeRepository = require("../repositories/privacidade.repository");
const { TERMOS_VERSION } = require("../config/lgpd");

function rotaLivreParaTermos(req) {
  const url = String(req.originalUrl || req.url || "").split("?")[0];

  return [
    "/api/privacidade/termos-status",
    "/api/privacidade/aceite",
    "/api/privacidade/exportar",
    "/api/privacidade/minha-conta",
  ].includes(url);
}

function usuarioTemTermosPendentes(usuario) {
  return (
    Number(usuario.aceitou_termos || 0) !== 1 ||
    String(usuario.versao_termos || "") !== TERMOS_VERSION
  );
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
      throw new Error("JWT_SECRET nÃ£o configurado.");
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
    const usuarioPrivacidade = await privacidadeRepository.buscarTermosUsuario(
      req.usuario.id,
    );

    if (
      !usuarioPrivacidade ||
      Number(usuarioPrivacidade.conta_excluida || 0) === 1
    ) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "Conta inativa. Faça login novamente.",
      });
    }

    if (!rotaLivreParaTermos(req)) {
      if (usuarioTemTermosPendentes(usuarioPrivacidade)) {
        return res.status(428).json({
          sucesso: false,
          codigo: "TERMOS_PENDENTES",
          mensagem:
            "Ã‰ necessÃ¡rio aceitar os Termos de Uso e a PolÃ­tica de Privacidade atualizados para continuar.",
        });
      }
    }

    return next();
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao validar consentimento de privacidade.",
    });
  }
}

module.exports = verificarToken;
