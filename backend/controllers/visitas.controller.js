const visitasService = require("../services/visitas.service");
const logger = require("../utils/logger");

function mensagemPublica(erro, fallback) {
  return erro?.status && erro.status < 500 ? erro.message : fallback;
}

function responderErro(res, erro, statusPadrao, fallback) {
  logger.error("Erro ao processar visita.", erro);

  return res.status(erro.status || statusPadrao).json({
    sucesso: false,
    mensagem: mensagemPublica(erro, fallback),
  });
}

async function listarTodos(req, res) {
  try {
    const visitas = await visitasService.listarTodos();
    return res.status(200).json(visitas);
  } catch (erro) {
    return responderErro(res, erro, 500, "Erro ao listar visitas.");
  }
}

async function buscarPorId(req, res) {
  try {
    const visita = await visitasService.buscarPorId(req.params.id, req.usuario);

    if (!visita) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Visita nao encontrada.",
      });
    }

    return res.status(200).json(visita);
  } catch (erro) {
    return responderErro(res, erro, 500, "Erro ao buscar visita.");
  }
}

async function listarMinhas(req, res) {
  try {
    const visitas = await visitasService.listarMinhas(req.usuario);
    return res.status(200).json({ sucesso: true, visitas });
  } catch (erro) {
    return responderErro(res, erro, 500, "Erro ao listar visitas.");
  }
}

async function listarMinhasProprietario(req, res) {
  try {
    const visitas = await visitasService.listarMinhasDoProprietario(req.usuario);
    return res.status(200).json({ sucesso: true, visitas });
  } catch (erro) {
    return responderErro(res, erro, 500, "Erro ao listar visitas do proprietario.");
  }
}

async function listarHorariosImovel(req, res) {
  try {
    const resultado = await visitasService.listarHorariosDoImovel(
      req.params.id,
      req.query.data,
      req.usuario,
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return responderErro(res, erro, 400, "Erro ao listar horarios.");
  }
}

async function cadastrar(req, res) {
  try {
    const id = await visitasService.cadastrar(req.body, req.usuario);

    return res.status(201).json({
      sucesso: true,
      mensagem: "Visita cadastrada com sucesso.",
      id,
    });
  } catch (erro) {
    return responderErro(res, erro, 400, "Erro ao cadastrar visita.");
  }
}

async function atualizar(req, res) {
  try {
    const resultado = await visitasService.atualizar(req.params.id, req.body);
    return res.status(200).json(resultado);
  } catch (erro) {
    return responderErro(res, erro, 400, "Erro ao atualizar visita.");
  }
}

async function excluir(req, res) {
  try {
    const resultado = await visitasService.excluir(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return responderErro(res, erro, 400, "Erro ao excluir visita.");
  }
}

async function aprovar(req, res) {
  try {
    const resultado = await visitasService.aprovar(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return responderErro(res, erro, 400, "Erro ao aprovar visita.");
  }
}

async function aceitar(req, res) {
  try {
    const resultado = await visitasService.aceitar(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return responderErro(res, erro, 400, "Erro ao aceitar visita.");
  }
}

async function recusar(req, res) {
  try {
    const resultado = await visitasService.recusar(
      req.params.id,
      req.body?.motivo,
      req.usuario,
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return responderErro(res, erro, 400, "Erro ao recusar visita.");
  }
}

async function cancelar(req, res) {
  try {
    const resultado = await visitasService.cancelar(
      req.params.id,
      req.body?.motivo,
      req.usuario,
    );
    return res.status(200).json(resultado);
  } catch (erro) {
    return responderErro(res, erro, 400, "Erro ao cancelar visita.");
  }
}

async function realizar(req, res) {
  try {
    const resultado = await visitasService.realizar(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return responderErro(res, erro, 400, "Erro ao concluir visita.");
  }
}

async function concluir(req, res) {
  try {
    const resultado = await visitasService.concluir(req.params.id, req.usuario);
    return res.status(200).json(resultado);
  } catch (erro) {
    return responderErro(res, erro, 400, "Erro ao concluir visita.");
  }
}

async function listarPendentes(req, res) {
  try {
    const visitas = await visitasService.listarPendentes();
    return res.status(200).json(visitas);
  } catch (erro) {
    return responderErro(res, erro, 500, "Erro ao listar visitas pendentes.");
  }
}

async function listarPorProprietario(req, res) {
  try {
    const visitas = await visitasService.listarPorProprietario(
      req.params.id,
      req.usuario,
    );
    return res.status(200).json(visitas);
  } catch (erro) {
    return responderErro(res, erro, 500, "Erro ao listar visitas do proprietario.");
  }
}

async function listarPorLocatario(req, res) {
  try {
    const visitas = await visitasService.listarPorLocatario(
      req.params.id,
      req.usuario,
    );
    return res.status(200).json(visitas);
  } catch (erro) {
    return responderErro(res, erro, 500, "Erro ao listar visitas do locatario.");
  }
}

module.exports = {
  listarTodos,
  buscarPorId,
  listarMinhas,
  listarMinhasProprietario,
  listarHorariosImovel,
  cadastrar,
  atualizar,
  excluir,
  aprovar,
  aceitar,
  recusar,
  cancelar,
  realizar,
  concluir,
  listarPendentes,
  listarPorProprietario,
  listarPorLocatario,
};
