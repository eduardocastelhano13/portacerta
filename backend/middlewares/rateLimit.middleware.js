const { ipKeyGenerator, rateLimit } = require("express-rate-limit");

function normalizarEmail(valor) {
  return String(valor || "")
    .trim()
    .toLowerCase();
}

function obterRetryAfterSegundos(req) {
  const resetTime = req.rateLimit?.resetTime;

  if (!resetTime) return undefined;

  return Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000));
}

function criarMensagem(mensagemPadrao) {
  return (req, res) => {
    const retryAfter = obterRetryAfterSegundos(req);

    return res.status(429).json({
      sucesso: false,
      mensagem: retryAfter
        ? `${mensagemPadrao} Tente novamente em ${retryAfter} segundos.`
        : mensagemPadrao,
      retryAfter,
    });
  };
}

function chaveIpEmail(req) {
  const email = normalizarEmail(req.body?.email);
  return `${ipKeyGenerator(req.ip)}:${email || "sem-email"}`;
}

function criarRateLimit({
  janelaMs,
  limite,
  mensagem,
  keyGenerator,
  skipSuccessfulRequests = false,
}) {
  return rateLimit({
    windowMs: janelaMs,
    limit: limite,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    keyGenerator,
    skipSuccessfulRequests,
    handler: criarMensagem(mensagem),
  });
}

const limiteGlobalApi = criarRateLimit({
  janelaMs: 15 * 60 * 1000,
  limite: 600,
  mensagem: "Muitas requisições. Aguarde alguns instantes.",
});

const limiteLogin = criarRateLimit({
  janelaMs: 15 * 60 * 1000,
  limite: 5,
  mensagem: "Muitas tentativas de login.",
  keyGenerator: chaveIpEmail,
  skipSuccessfulRequests: true,
});

const limiteLoginIp = criarRateLimit({
  janelaMs: 15 * 60 * 1000,
  limite: 20,
  mensagem: "Muitas tentativas de login.",
  skipSuccessfulRequests: true,
});

const limiteCadastro = criarRateLimit({
  janelaMs: 60 * 60 * 1000,
  limite: 5,
  mensagem: "Muitas tentativas de cadastro.",
});

const limiteEsqueciSenha = criarRateLimit({
  janelaMs: 15 * 60 * 1000,
  limite: 5,
  mensagem: "Muitas solicitações de recuperação de senha.",
  keyGenerator: chaveIpEmail,
});

const limiteEsqueciSenhaIp = criarRateLimit({
  janelaMs: 15 * 60 * 1000,
  limite: 10,
  mensagem: "Muitas solicitações de recuperação de senha.",
});

const limiteRedefinirSenha = criarRateLimit({
  janelaMs: 15 * 60 * 1000,
  limite: 10,
  mensagem: "Muitas tentativas de redefinição de senha.",
});

const limiteCriarPreferenciaPagamento = criarRateLimit({
  janelaMs: 60 * 1000,
  limite: 6,
  mensagem: "Muitas tentativas de pagamento.",
});

const limitePromoverAdministrador = criarRateLimit({
  janelaMs: 15 * 60 * 1000,
  limite: 5,
  mensagem: "Muitas tentativas de confirmação.",
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip)}:${req.usuario?.id || "admin-desconhecido"}`,
  skipSuccessfulRequests: true,
});

const limiteAgendarVisitaAdmin = criarRateLimit({
  janelaMs: 15 * 60 * 1000,
  limite: 30,
  mensagem: "Muitas tentativas de agendamento.",
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip)}:${req.usuario?.id || "admin-desconhecido"}`,
});

module.exports = {
  criarRateLimit,
  limiteGlobalApi,
  limiteLoginIp,
  limiteLogin,
  limiteCadastro,
  limiteEsqueciSenhaIp,
  limiteEsqueciSenha,
  limiteRedefinirSenha,
  limiteCriarPreferenciaPagamento,
  limitePromoverAdministrador,
  limiteAgendarVisitaAdmin,
};
