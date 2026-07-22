const crypto = require("crypto");
const usuarioRepository = require("../repositories/usuario.repository");
const recuperacaoSenhaRepository = require("../repositories/recuperacaoSenha.repository");
const mailService = require("../services/mail.service");
const privacidadeService = require("../services/privacidade.service");
const { obterBcryptRounds, senhaForte } = require("../utils/security");

const MENSAGEM_GENERICA =
  "Se o e-mail informado estiver cadastrado, enviaremos as instrucoes para redefinir sua senha.";
const MENSAGEM_LINK_INVALIDO = "Link invalido ou expirado.";

function normalizarEmail(email) {
  return String(email || "")
    .trim()
    .toLowerCase();
}

function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function gerarTokenHash(token) {
  return crypto
    .createHash("sha256")
    .update(String(token || ""))
    .digest("hex");
}

function criarTokenSeguro() {
  const token = crypto.randomBytes(32).toString("hex");

  return {
    token,
    tokenHash: gerarTokenHash(token),
  };
}

function obterMinutosExpiracao() {
  const minutos = Number(process.env.RESET_PASSWORD_EXPIRES_MINUTES || 30);
  return Number.isFinite(minutos) && minutos > 0 ? minutos : 30;
}

function obterTokenDaRequisicao(req) {
  return String(
    req.params?.token || req.query?.token || req.body?.token || "",
  ).trim();
}

async function solicitarRecuperacaoSenha(req, res) {
  const email = normalizarEmail(req.body?.email);

  if (!emailValido(email)) {
    return res.status(400).json({
      sucesso: false,
      mensagem: "Informe um e-mail valido.",
    });
  }

  try {
    await recuperacaoSenhaRepository.limparTokensExpirados();

    const usuario = await usuarioRepository.buscarPorEmail(email);

    if (usuario) {
      const minutosExpiracao = obterMinutosExpiracao();
      const { token, tokenHash } = criarTokenSeguro();
      const expiraEm = new Date(Date.now() + minutosExpiracao * 60 * 1000);

      await recuperacaoSenhaRepository.criarTokenRecuperacao({
        usuarioId: usuario.id,
        tokenHash,
        expiraEm,
      });

      try {
        await mailService.enviarEmailRedefinicaoSenha({
          email: usuario.email,
          nome: usuario.nome,
          token,
          expiraEmMinutos: minutosExpiracao,
        });
      } catch (error) {
        console.error("Erro ao enviar e-mail de recuperacao:", error.message);
        await recuperacaoSenhaRepository
          .invalidarTokensDoUsuario(usuario.id)
          .catch((erroInvalidacao) => {
            console.error(
              "Erro ao limpar token apos falha de e-mail:",
              erroInvalidacao.message,
            );
          });
      }
    }

    return res.status(200).json({
      sucesso: true,
      mensagem: MENSAGEM_GENERICA,
    });
  } catch (error) {
    console.error("Erro ao solicitar recuperacao de senha:", error.message);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Falha interna ao processar a solicitacao.",
    });
  }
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
