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

// ALTERADO: guarda contra "usuario" nulo/indefinido antes de ler suas
// propriedades. Antes, se algum chamador passasse um objeto inesperado
// (ex.: undefined) para essa função, o acesso a "usuario.aceitou_termos"
// geraria TypeError não tratado.
function usuarioTemTermosPendentes(usuario) {
  if (!usuario) return true;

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
      mensagem: "Faça login para continuar.",
    });
  }

  const token = authHeader.slice(7).trim();

  if (!token) {
    return res.status(401).json({
      sucesso: false,
      mensagem: "Sessão inválida. Faça login novamente.",
    });
  }

  try {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET não configurado.");
    }

    req.usuario = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch (error) {
    return res.status(401).json({
      sucesso: false,
      mensagem:
        error.name === "TokenExpiredError"
          ? "Sessão expirada. Faça login novamente."
          : "Sessão inválida. Faça login novamente.",
    });
  }

  // ALTERADO: a validação de consentimento passou a ter seu próprio
  // try/catch, separado do restante da lógica. Isso deixa claro que
  // qualquer erro cai aqui, e o log agora inclui o erro original
  // (error.message / error.code) para diagnosticar problemas de banco
  // reais em vez de mascará-los com uma mensagem genérica.
  let usuarioPrivacidade;

  try {
    usuarioPrivacidade = await privacidadeRepository.buscarTermosUsuario(
      req.usuario.id,
    );
  } catch (error) {
    console.error(
      "Erro ao validar consentimento de privacidade.",
      error?.code || error?.message || error,
    );

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao validar consentimento de privacidade.",
    });
  }

  // ALTERADO: acesso a "usuarioPrivacidade" já era null-safe aqui
  // (checagem explícita de "!usuarioPrivacidade"), mantido como estava.
  if (!usuarioPrivacidade || Number(usuarioPrivacidade.conta_excluida || 0) === 1) {
    return res.status(401).json({
      sucesso: false,
      mensagem: "Conta inativa. Faça login novamente.",
    });
  }

  if (!rotaLivreParaTermos(req)) {
    if (usuarioTemTermosPendentes(usuarioPrivacidade)) {
      // ALTERADO: código renomeado de "TERMOS_PENDENTES" para
      // "CONSENTIMENTO_PRIVACIDADE_NECESSARIO", conforme solicitado.
      // O status HTTP já era 428 e continua sendo — só o "codigo" mudou,
      // então nenhum outro comportamento é afetado.
      return res.status(428).json({
        sucesso: false,
        codigo: "CONSENTIMENTO_PRIVACIDADE_NECESSARIO",
        mensagem:
          "É necessário aceitar os Termos de Uso e a Política de Privacidade atualizados para continuar.",
      });
    }
  }

  return next();
}

module.exports = verificarToken;
