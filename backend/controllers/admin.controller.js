const bcrypt = require("bcrypt");
const adminRepository = require("../repositories/admin.repository");
const pagamentosService = require("../services/pagamentos.service");
const visitasService = require("../services/visitas.service");
const logger = require("../utils/logger");

function normalizarId(valor) {
  const id = Number.parseInt(valor, 10);

  return Number.isInteger(id) && id > 0 ? id : null;
}

function perfilAdmin(perfil) {
  return ["admin", "administrador"].includes(
    String(perfil || "").trim().toLowerCase(),
  );
}

async function dashboard(req, res) {
  try {
    const dados = await adminRepository.dashboard();

    return res.status(200).json({
      sucesso: true,
      dashboard: dados,
    });
  } catch (error) {
    logger.error("Erro ao carregar dashboard administrativo.", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar dashboard.",
    });
  }
}

async function buscarConfiguracoes(req, res) {
  try {
    const configuracoes = await adminRepository.buscarConfiguracoes();

    return res.status(200).json({
      sucesso: true,
      configuracoes,
    });
  } catch (error) {
    logger.error("Erro ao carregar configuracoes administrativas.", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar configurações administrativas.",
    });
  }
}

async function salvarConfiguracoes(req, res) {
  try {
    const resultado = await adminRepository.salvarConfiguracoes(
      req.body,
      req.usuario.id,
    );

    return res.status(200).json(resultado);
  } catch (error) {
    logger.error("Erro ao salvar configuracoes administrativas.", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao salvar configurações administrativas.",
    });
  }
}

async function listarUsuariosDisponiveisParaAdmin(req, res) {
  try {
    const resultado = await adminRepository.listarUsuariosDisponiveisParaAdmin({
      busca: req.query?.busca,
      pagina: req.query?.pagina,
      limite: req.query?.limite,
      administradorId: req.usuario.id,
    });

    return res.status(200).json({
      sucesso: true,
      usuarios: resultado.usuarios,
      paginacao: resultado.paginacao,
    });
  } catch (error) {
    logger.error("Erro ao listar usuarios disponiveis para promocao.", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar usuários disponíveis.",
    });
  }
}

async function promoverUsuarioAdministrador(req, res) {
  try {
    const usuarioId = normalizarId(req.params.usuarioId);
    const senhaConfirmacao = String(req.body?.senha_confirmacao || "");

    if (!usuarioId) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Usuário inválido.",
      });
    }

    if (!senhaConfirmacao) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Informe sua senha para confirmar.",
      });
    }

    const administrador = await adminRepository.buscarAdministradorComSenha(
      req.usuario.id,
    );

    if (
      !administrador ||
      !perfilAdmin(administrador.perfil) ||
      Number(administrador.conta_excluida || 0) === 1
    ) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Acesso negado.",
      });
    }

    const senhaValida =
      Boolean(administrador.senha) &&
      (await bcrypt.compare(senhaConfirmacao, administrador.senha));

    if (!senhaValida) {
      return res.status(401).json({
        sucesso: false,
        mensagem: "Senha de confirmação incorreta.",
      });
    }

    const resultado = await adminRepository.promoverUsuarioParaAdministrador({
      usuarioId,
      administradorId: req.usuario.id,
      ipOrigem: req.ip,
      userAgent: req.get("user-agent"),
    });

    return res.status(200).json(resultado);
  } catch (error) {
    logger.error("Erro ao promover usuario a administrador.", error);

    const status = Number(error.status || 500);

    if ([400, 403, 404, 409].includes(status)) {
      return res.status(status).json({
        sucesso: false,
        mensagem: error.message,
      });
    }

    return res.status(500).json({
      sucesso: false,
      mensagem: "Não foi possível concluir a promoção. Tente novamente.",
    });
  }
}

async function listarImoveisDisponiveisVisita(req, res) {
  try {
    const resultado = await adminRepository.listarImoveisDisponiveisVisita({
      busca: req.query?.busca,
      pagina: req.query?.pagina,
      limite: req.query?.limite,
    });

    return res.status(200).json({
      sucesso: true,
      imoveis: resultado.imoveis,
      paginacao: resultado.paginacao,
    });
  } catch (error) {
    logger.error("Erro ao listar imoveis disponiveis para visita.", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar imóveis disponíveis.",
    });
  }
}

async function listarUsuariosDisponiveisVisita(req, res) {
  try {
    const resultado = await adminRepository.listarUsuariosDisponiveisVisita({
      busca: req.query?.busca,
      pagina: req.query?.pagina,
      limite: req.query?.limite,
    });

    return res.status(200).json({
      sucesso: true,
      usuarios: resultado.usuarios,
      paginacao: resultado.paginacao,
    });
  } catch (error) {
    logger.error("Erro ao listar usuarios disponiveis para visita.", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar usuários disponíveis.",
    });
  }
}

async function agendarVisitaAdmin(req, res) {
  try {
    const resultado = await visitasService.agendarPorAdmin(req.body, req.usuario, {
      ipOrigem: req.ip,
      userAgent: req.get("user-agent"),
    });

    return res.status(201).json(resultado);
  } catch (error) {
    logger.error("Erro ao agendar visita pelo admin.", error);

    const status = Number(error.status || 500);

    if ([400, 401, 403, 404, 409, 422, 429].includes(status)) {
      return res.status(status).json({
        sucesso: false,
        mensagem: error.message,
      });
    }

    return res.status(500).json({
      sucesso: false,
      mensagem: "Não foi possível agendar a visita. Tente novamente.",
    });
  }
}

async function dashboardProprietario(req, res) {
  try {
    const dados = await adminRepository.dashboardProprietario(req.usuario.id);

    return res.status(200).json({
      sucesso: true,
      dashboard: dados,
    });
  } catch (error) {
    logger.error("Erro ao carregar dashboard do proprietario.", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar dashboard do proprietário.",
    });
  }
}

async function resumoFinanceiro(req, res) {
  try {
    const resumo = await pagamentosService.resumoFinanceiroAdmin();

    return res.status(200).json({
      sucesso: true,
      resumo,
    });
  } catch (error) {
    logger.error("Erro ao carregar resumo financeiro administrativo.", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar resumo financeiro.",
    });
  }
}

async function transacoesFinanceiras(req, res) {
  try {
    const transacoes = await pagamentosService.listarTodos();

    return res.status(200).json({
      sucesso: true,
      transacoes,
    });
  } catch (error) {
    logger.error("Erro ao carregar transacoes financeiras administrativas.", error);

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar transacoes financeiras.",
    });
  }
}
module.exports = {
  dashboard,
  buscarConfiguracoes,
  salvarConfiguracoes,
  listarUsuariosDisponiveisParaAdmin,
  promoverUsuarioAdministrador,
  listarImoveisDisponiveisVisita,
  listarUsuariosDisponiveisVisita,
  agendarVisitaAdmin,
  dashboardProprietario,
  resumoFinanceiro,
  transacoesFinanceiras,
};
