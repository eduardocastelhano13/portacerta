const crypto = require("crypto");
const recuperacaoSenhaRepository = require("../repositories/recuperacaoSenha.repository");
const privacidadeService = require("../services/privacidade.service");
const { obterBcryptRounds, senhaForte } = require("../utils/security");

const MENSAGEM_RECUPERACAO_INDISPONIVEL =
  "Recuperacao por e-mail temporariamente indisponivel.";
const MENSAGEM_LINK_INVALIDO = "Link invalido ou expirado.";

function gerarTokenHash(token) {
  return crypto
    .createHash("sha256")
    .update(String(token || ""))
    .digest("hex");
}

function obterTokenDaRequisicao(req) {
  return String(
    req.params?.token || req.query?.token || req.body?.token || "",
  ).trim();
}

async function solicitarRecuperacaoSenha(req, res) {
  return res.status(503).json({
    success: false,
    message: MENSAGEM_RECUPERACAO_INDISPONIVEL,
    sucesso: false,
    mensagem: MENSAGEM_RECUPERACAO_INDISPONIVEL,
  });
}

async function validarTokenRedefinicao(req, res) {
  const token = obterTokenDaRequisicao(req);

  if (!token) {
    return res.status(400).json({
      valido: false,
      mensagem: MENSAGEM_LINK_INVALIDO,
    });
  }

  try {
    const tokenHash = gerarTokenHash(token);
    const tokenValido =
      await recuperacaoSenhaRepository.buscarTokenValido(tokenHash);

    if (!tokenValido) {
      return res.status(400).json({
        valido: false,
        mensagem: MENSAGEM_LINK_INVALIDO,
      });
    }

    return res.status(200).json({ sucesso: true, valido: true });
  } catch (error) {
    console.error("Erro ao validar token de redefinicao:", error.message);

    return res.status(500).json({
      valido: false,
      mensagem: "Falha interna ao validar o link.",
    });
  }
}

async function redefinirSenha(req, res) {
  const token = obterTokenDaRequisicao(req);
  const novaSenha = String(req.body?.novaSenha || req.body?.senha || "");
  const confirmarSenha =
    req.body?.confirmarSenha ??
    req.body?.confirmacao ??
    req.body?.confirmPassword;

  if (!token || !novaSenha || confirmarSenha === undefined) {
    return res.status(400).json({
      sucesso: false,
      mensagem: "Informe o token, a nova senha e a confirmacao.",
    });
  }

  if (novaSenha !== String(confirmarSenha || "")) {
    return res.status(400).json({
      sucesso: false,
      mensagem: "A confirmacao nao coincide com a nova senha.",
    });
  }

  if (!senhaForte(novaSenha)) {
    return res.status(400).json({
      sucesso: false,
      mensagem:
        "A nova senha deve ter pelo menos 8 caracteres, uma letra maiuscula, uma letra minuscula e um numero.",
    });
  }

  try {
    const tokenHash = gerarTokenHash(token);
    const resultado = await recuperacaoSenhaRepository.redefinirSenhaComToken(
      tokenHash,
      novaSenha,
      obterBcryptRounds(),
    );

    if (!resultado.sucesso) {
      return res.status(resultado.motivo === "expirado" ? 410 : 400).json({
        sucesso: false,
        mensagem: MENSAGEM_LINK_INVALIDO,
      });
    }

    await privacidadeService.registrarLog(
      req,
      resultado.usuarioId,
      "alteracao_senha",
    );

    return res.status(200).json({
      sucesso: true,
      mensagem: "Senha redefinida com sucesso.",
    });
  } catch (error) {
    console.error("Erro ao redefinir senha:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Falha interna ao redefinir a senha.",
    });
  }
}

module.exports = {
  solicitarRecuperacaoSenha,
  validarTokenRedefinicao,
  redefinirSenha,
};
