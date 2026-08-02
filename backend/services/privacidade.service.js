const bcrypt = require("bcrypt");
const privacidadeRepository = require("../repositories/privacidade.repository");
const usuarioRepository = require("../repositories/usuario.repository");
const { TERMOS_VERSION, PRIVACY_CONTACT_EMAIL } = require("../config/lgpd");
const logger = require("../utils/logger");

function obterIp(req) {
  return String(
    req.headers["x-forwarded-for"] || req.socket?.remoteAddress || req.ip || "",
  )
    .split(",")[0]
    .trim()
    .slice(0, 45);
}

function obterUserAgent(req) {
  return String(req.headers["user-agent"] || "").slice(0, 255);
}

function consentimentoAceito(valor) {
  return valor === true || valor === "true" || valor === "on" || valor === 1 || valor === "1";
}

function consentimentoMarketing(valor) {
  return consentimentoAceito(valor);
}

function validarConsentimentoCadastro(body) {
  if (!consentimentoAceito(body?.aceitou_termos)) {
    const error = new Error(
      "É necessário aceitar os Termos de Uso e a Política de Privacidade para criar sua conta.",
    );
    error.status = 400;
    throw error;
  }
}

async function montarConsentimentoCadastro(req) {
  await privacidadeRepository.ensurePrivacidadeSchema();
  validarConsentimentoCadastro(req.body);

  return {
    aceitou_termos: true,
    versao_termos: TERMOS_VERSION,
    ip_aceite: obterIp(req),
    user_agent_aceite: obterUserAgent(req),
    aceitou_marketing: consentimentoMarketing(req.body?.aceitou_marketing),
  };
}

async function registrarLog(req, usuarioId, acao) {
  await privacidadeRepository.registrarLog({
    usuarioId,
    acao,
    ip: obterIp(req),
    userAgent: obterUserAgent(req),
  });
}

async function verificarConsentimento(usuarioId) {
  const usuario = await privacidadeRepository.buscarTermosUsuario(usuarioId);

  if (!usuario) {
    logger.warn("Consentimento necessario.", {
      usuarioId,
      motivo: "usuario_inexistente",
    });

    return {
      aceito: false,
      necessario: true,
      motivo: "usuario_inexistente",
      usuarioInexistente: true,
    };
  }

  if (Number(usuario.conta_excluida || 0) === 1) {
    logger.warn("Consentimento necessario.", {
      usuarioId,
      motivo: "conta_inativa",
    });

    return {
      aceito: false,
      necessario: true,
      motivo: "conta_inativa",
      contaInativa: true,
      usuario,
    };
  }

  const consentimento =
    await privacidadeRepository.buscarConsentimentoAtual(usuarioId);

  if (!consentimento) {
    logger.warn("Consentimento necessario.", {
      usuarioId,
      motivo: "registro_inexistente",
    });

    return {
      aceito: false,
      necessario: true,
      motivo: "registro_inexistente",
      usuario,
    };
  }

  if (Number(usuario.aceitou_termos || 0) !== 1) {
    logger.warn("Consentimento necessario.", {
      usuarioId,
      motivo: "nao_aceitou_termos",
    });

    return {
      aceito: false,
      necessario: true,
      motivo: "nao_aceitou_termos",
      usuario,
      registro: consentimento,
    };
  }

  if (String(usuario.versao_termos || "") !== TERMOS_VERSION) {
    logger.warn("Consentimento necessario.", {
      usuarioId,
      motivo: "versao_desatualizada",
      versaoAceita: usuario.versao_termos || null,
      versaoAtual: TERMOS_VERSION,
    });

    return {
      aceito: false,
      necessario: true,
      motivo: "versao_desatualizada",
      usuario,
      registro: consentimento,
    };
  }

  return {
    aceito: true,
    necessario: false,
    motivo: null,
    usuario,
    registro: consentimento,
  };
}

async function statusTermos(usuarioId) {
  const resultado = await verificarConsentimento(usuarioId);
  const termos = resultado.usuario || null;

  return {
    sucesso: true,
    pendente: !resultado.aceito,
    motivo: resultado.motivo,
    aceitou_termos: Boolean(termos?.aceitou_termos),
    versao_termos_atual: TERMOS_VERSION,
    versao_termos_aceita: termos?.versao_termos || null,
    data_aceite: termos?.data_aceite || null,
    aceitou_marketing: Boolean(termos?.aceitou_marketing),
    registro_aceite_encontrado: Boolean(resultado.registro),
    contato_privacidade: PRIVACY_CONTACT_EMAIL,
  };
}

async function aceitarTermos(req) {
  if (!consentimentoAceito(req.body?.aceitou_termos)) {
    const error = new Error(
      "É necessário aceitar os Termos de Uso e a Política de Privacidade para continuar.",
    );
    error.status = 400;
    throw error;
  }

  const usuarioId = req.usuario.id;

  await privacidadeRepository.registrarAceite({
    usuarioId,
    ip: obterIp(req),
    userAgent: obterUserAgent(req),
    aceitouMarketing: consentimentoMarketing(req.body?.aceitou_marketing),
  });
  await registrarLog(req, usuarioId, "aceite_termos");

  return statusTermos(usuarioId);
}

async function exportarMeusDados(req) {
  const usuarioId = req.usuario.id;
  const dados = await privacidadeRepository.exportarDadosUsuario(usuarioId);
  await registrarLog(req, usuarioId, "download_dados");
  return dados;
}

async function excluirMinhaConta(req) {
  const usuarioId = req.usuario.id;
  const confirmacao = String(req.body?.confirmacao || "").trim().toUpperCase();

  if (confirmacao !== "EXCLUIR") {
    const error = new Error("Digite EXCLUIR para confirmar a exclusão da conta.");
    error.status = 400;
    throw error;
  }

  const usuario = await usuarioRepository.buscarComSenhaPorId(usuarioId);

  if (!usuario) {
    const error = new Error("Usuário não encontrado.");
    error.status = 404;
    throw error;
  }

  if (usuario.senha) {
    const senhaAtual = String(req.body?.senha_atual || req.body?.senhaAtual || "");
    const senhaCorreta = await bcrypt.compare(senhaAtual, usuario.senha);

    if (!senhaCorreta) {
      const error = new Error("Senha atual incorreta.");
      error.status = 400;
      throw error;
    }
  }

  await registrarLog(req, usuarioId, "exclusao_conta");
  const resultado = await privacidadeRepository.anonimizarConta(usuarioId);

  return {
    sucesso: true,
    ja_excluida: Boolean(resultado.jaExcluida),
    mensagem:
      "Conta excluída. Dados pessoais foram removidos ou anonimizados; registros obrigatórios poderão permanecer armazenados conforme a legislação.",
  };
}

module.exports = {
  TERMOS_VERSION,
  obterIp,
  obterUserAgent,
  consentimentoAceito,
  montarConsentimentoCadastro,
  registrarLog,
  verificarConsentimento,
  statusTermos,
  aceitarTermos,
  exportarMeusDados,
  excluirMinhaConta,
};
