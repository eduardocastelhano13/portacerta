const contratosService = require("../services/contratos.service");
const fs = require("fs");
const { arquivoParecePdf } = require("../utils/fileSecurity");
const { publicErrorMessage } = require("../utils/publicErrors");

function mensagemPublica(error, fallback) {
  return publicErrorMessage(error, fallback);
}

function ocultarCamposInternos(contrato) {
  if (!contrato || typeof contrato !== "object") return contrato;

  const { caminho_arquivo, ...seguro } = contrato;
  return seguro;
}

function ocultarCamposInternosLista(contratos) {
  return Array.isArray(contratos)
    ? contratos.map((contrato) => ocultarCamposInternos(contrato))
    : [];
}

function validarPdfUpload(req, res) {
  if (!req.file) return true;

  if (!arquivoParecePdf(req.file.path, req.file.mimetype)) {
    fs.unlinkSync(req.file.path);
    res.status(400).json({
      sucesso: false,
      mensagem: "Arquivo PDF inválido.",
    });
    return false;
  }

  return true;
}

async function listarTodos(req, res) {
  try {
    const contratos = await contratosService.listarTodos();

    return res.json(ocultarCamposInternosLista(contratos));
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao listar contratos.",
    });
  }
}

async function meus(req, res) {
  try {
    const contratos = await contratosService.listarMeus(req.usuario.id);

    return res.json(ocultarCamposInternosLista(contratos));
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao listar contratos."),
    });
  }
}

async function buscarPorId(req, res) {
  try {
    const contrato = await contratosService.buscarPorId(
      req.params.id,
      req.usuario,
    );

    if (!contrato) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Contrato não encontrado.",
      });
    }

    return res.json(ocultarCamposInternos(contrato));
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao buscar contrato."),
    });
  }
}

async function cadastrar(req, res) {
  try {
    if (!validarPdfUpload(req, res)) return;

    const dados = {
      ...req.body,
      nome_arquivo: req.file ?req.file.filename : null,
      caminho_arquivo: req.file ?req.file.path : null,
    };

    const id = await contratosService.cadastrar(dados);

    return res.status(201).json({
      sucesso: true,
      mensagem: "Contrato cadastrado com sucesso!",
      id,
    });
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao cadastrar contrato.",
    });
  }
}

async function atualizar(req, res) {
  try {
    if (!validarPdfUpload(req, res)) return;

    const dados = {
      ...req.body,
      nome_arquivo: req.file ?req.file.filename : undefined,
      caminho_arquivo: req.file ?req.file.path : undefined,
    };

    const resultado = await contratosService.atualizar(req.params.id, dados);

    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao atualizar contrato.",
    });
  }
}

async function excluir(req, res) {
  try {
    const resultado = await contratosService.excluir(req.params.id);

    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao excluir contrato.",
    });
  }
}

module.exports = {
  listarTodos,
  meus,
  buscarPorId,
  cadastrar,
  atualizar,
  excluir,
};
