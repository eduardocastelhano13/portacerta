const avaliacoesRepository = require("../repositories/avaliacoes.repository");
const proprietariosRepository = require("../repositories/proprietarios.repository");
const { publicErrorMessage } = require("../utils/publicErrors");

function criarErro(mensagem, status = 400) {
  const erro = new Error(mensagem);
  erro.status = status;
  return erro;
}

function mensagemPublica(error, fallback) {
  return publicErrorMessage(error, fallback);
}

function perfilPodeAvaliar(perfil) {
  return ["usuario", "locatario"].includes(
    String(perfil || "").trim().toLowerCase(),
  );
}

function normalizarComentario(valor) {
  return String(valor || "").trim().slice(0, 1000);
}

function validarNota(valor) {
  const nota = Number(valor);

  if (!Number.isInteger(nota) || nota < 1 || nota > 5) {
    throw criarErro("Informe uma nota entre 1 e 5.", 400);
  }

  return nota;
}

async function listarPorProprietario(req, res) {
  try {
    const proprietario = await proprietariosRepository.buscarPorId(req.params.id);

    if (!proprietario) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Proprietário não encontrado.",
      });
    }

    const [resumo, avaliacoes] = await Promise.all([
      avaliacoesRepository.resumoPorProprietario(req.params.id),
      avaliacoesRepository.listarPorProprietario(req.params.id),
    ]);

    return res.json({
      media: resumo.media,
      total: resumo.total,
      avaliacoes,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao listar avaliações."),
    });
  }
}

async function criar(req, res) {
  try {
    if (!perfilPodeAvaliar(req.usuario?.perfil)) {
      throw criarErro("Seu perfil não pode avaliar proprietários.", 403);
    }

    const proprietarioId = Number(req.params.id);
    const imovelId = Number(req.body?.imovel_id || req.body?.imovelId);
    const nota = validarNota(req.body?.nota);
    const comentario = normalizarComentario(req.body?.comentario);
    const proprietario = await proprietariosRepository.buscarPorId(proprietarioId);

    if (!proprietario) {
      throw criarErro("Proprietário não encontrado.", 404);
    }

    if (!imovelId || !Number.isInteger(imovelId)) {
      throw criarErro("Informe o imóvel avaliado.", 400);
    }

    if (Number(proprietario.usuario_id) === Number(req.usuario.id)) {
      throw criarErro("Você não pode avaliar a si mesmo.", 403);
    }

    const duplicada = await avaliacoesRepository.buscarDuplicada({
      proprietarioId,
      avaliadorUsuarioId: req.usuario.id,
      imovelId,
    });

    if (duplicada) {
      throw criarErro("Você já avaliou este proprietário para este imóvel.", 409);
    }

    const temVinculo = await avaliacoesRepository.usuarioTemVinculo({
      usuarioId: req.usuario.id,
      proprietarioId,
      imovelId,
    });

    if (!temVinculo) {
      throw criarErro(
        "Você precisa ter uma visita aprovada/realizada ou contrato com este proprietário para avaliar.",
        403,
      );
    }

    const avaliacao = await avaliacoesRepository.criar({
      proprietarioId,
      avaliadorUsuarioId: req.usuario.id,
      imovelId,
      nota,
      comentario,
    });
    const resumo = await avaliacoesRepository.resumoPorProprietario(proprietarioId);

    return res.status(201).json({
      sucesso: true,
      mensagem: "Avaliação enviada com sucesso.",
      avaliacao,
      resumo,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao enviar avaliação."),
    });
  }
}

async function minhas(req, res) {
  try {
    const avaliacoes = await avaliacoesRepository.listarMinhas(req.usuario.id);

    return res.json({
      sucesso: true,
      avaliacoes,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao listar suas avaliações."),
    });
  }
}

async function atualizar(req, res) {
  try {
    const nota = validarNota(req.body?.nota);
    const comentario = normalizarComentario(req.body?.comentario);
    const atualizado = await avaliacoesRepository.atualizar(req.params.id, req.usuario.id, {
      nota,
      comentario,
    });

    if (!atualizado) {
      throw criarErro("Avaliação não encontrada.", 404);
    }

    return res.json({
      sucesso: true,
      mensagem: "Avaliação atualizada com sucesso.",
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao atualizar avaliação."),
    });
  }
}

async function excluir(req, res) {
  try {
    const removido = await avaliacoesRepository.excluir(req.params.id, req.usuario.id);

    if (!removido) {
      throw criarErro("Avaliação não encontrada.", 404);
    }

    return res.json({
      sucesso: true,
      mensagem: "Avaliação removida com sucesso.",
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao remover avaliação."),
    });
  }
}

module.exports = {
  listarPorProprietario,
  criar,
  minhas,
  atualizar,
  excluir,
};
