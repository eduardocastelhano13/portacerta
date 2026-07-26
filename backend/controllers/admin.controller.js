const adminRepository = require("../repositories/admin.repository");
const pagamentosService = require("../services/pagamentos.service");
const logger = require("../utils/logger");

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
  dashboardProprietario,
  resumoFinanceiro,
  transacoesFinanceiras,
};
