const proprietariosRepository = require("../repositories/proprietarios.repository");
const pagamentosService = require("../services/pagamentos.service");
const { publicErrorMessage } = require("../utils/publicErrors");

function getBaseUrl(req) {
  return `${req.protocol}://${req.get("host")}`;
}

function normalizarImagemPrincipalUrl(req, imovel) {
  if (!imovel?.imagem_principal_url) return imovel;

  const url = String(imovel.imagem_principal_url).replace(/\\/g, "/");

  if (/^https?:\/\//i.test(url)) {
    return {
      ...imovel,
      imagem_principal_url: url,
    };
  }

  return {
    ...imovel,
    imagem_principal_url: `${getBaseUrl(req)}${url.startsWith("/") ? "" : "/"}${url}`,
  };
}

async function listarTodos(req, res) {
  try {
    const proprietarios = await proprietariosRepository.listarTodos();

    return res.json(proprietarios);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao listar proprietários.",
    });
  }
}

async function buscarPorId(req, res) {
  try {
    const proprietario = await proprietariosRepository.buscarPorId(
      req.params.id,
    );

    if (!proprietario) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Proprietário não encontrado.",
      });
    }

    return res.json(proprietario);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao buscar proprietário.",
    });
  }
}

async function listarImoveis(req, res) {
  try {
    const proprietario = await proprietariosRepository.buscarPorId(
      req.params.id,
    );

    if (!proprietario) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Proprietário não encontrado.",
      });
    }

    const imoveis = await proprietariosRepository.listarImoveisPorProprietario(
      req.params.id,
    );

    return res.json(
      imoveis.map((imovel) => normalizarImagemPrincipalUrl(req, imovel)),
    );
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao listar imóveis do proprietário.",
    });
  }
}

async function resumoFinanceiro(req, res) {
  try {
    const resumo = await pagamentosService.resumoFinanceiroProprietario(
      req.usuario,
    );

    return res.json({
      sucesso: true,
      resumo,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: publicErrorMessage(
        error,
        "Erro ao carregar financeiro do proprietario.",
      ),
    });
  }
}

async function recebimentosFinanceiros(req, res) {
  try {
    const recebimentos = await pagamentosService.recebimentosProprietario(
      req.usuario,
    );

    return res.json({
      sucesso: true,
      recebimentos,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: publicErrorMessage(
        error,
        "Erro ao carregar recebimentos do proprietario.",
      ),
    });
  }
}

async function atualizar(req, res) {
  try {
    const resultado = await proprietariosRepository.atualizar(
      req.params.id,
      req.body,
    );

    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao atualizar proprietário.",
    });
  }
}

async function excluir(req, res) {
  try {
    const resultado = await proprietariosRepository.excluir(req.params.id);

    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao excluir proprietário.",
    });
  }
}

module.exports = {
  listarTodos,
  buscarPorId,
  listarImoveis,
  recebimentosFinanceiros,
  resumoFinanceiro,
  atualizar,
  excluir,
};
