const fs = require("fs");
const path = require("path");
const imagensRepository = require("../repositories/imoveisImagens.repository");
const imovelRepository = require("../repositories/imoveis.repository");
const proprietarioRepository = require("../repositories/proprietarios.repository");
const { arquivoPareceImagem } = require("../utils/fileSecurity");

function criarErro(mensagem, status = 400) {
  const erro = new Error(mensagem);
  erro.status = status;
  return erro;
}

async function upload(req) {
  try {
    const perfil = String(req.usuario?.perfil || "").toLowerCase();
    const isAdmin = perfil === "admin";
    const proprietario = isAdmin
      ?null
      : await proprietarioRepository.buscarPorUsuarioId(req.usuario.id);

    if (!isAdmin && !proprietario) {
      throw new Error("Apenas proprietários podem enviar imagens.");
    }

    const imovel = await imovelRepository.buscarPorId(req.params.id);

    if (!imovel) {
      throw new Error("Imóvel não encontrado.");
    }

    if (!isAdmin && imovel.proprietario_id !== proprietario.id) {
      throw new Error("Este imóvel não pertence ao usuário.");
    }

    const quantidadeAtual = await imagensRepository.contarImagens(
      req.params.id,
    );

    const quantidadeNovas = req.files.length;

    if (quantidadeAtual + quantidadeNovas > 20) {
      throw new Error("Cada imóvel pode possuir no máximo 20 imagens.");
    }

    const arquivoInvalido = req.files.find(
      (file) => !arquivoPareceImagem(file.path, file.mimetype),
    );

    if (arquivoInvalido) {
      throw new Error("Arquivo de imagem inválido.");
    }

    const possuiPrincipal = await imagensRepository.possuiImagemPrincipal(
      req.params.id,
    );

    const imagensSalvas = [];

    for (let i = 0; i < req.files.length; i++) {
      const arquivo = req.files[i];

      const principal = !possuiPrincipal && i === 0;

      const imagem = await imagensRepository.cadastrar(
        req.params.id,
        arquivo.filename,
        principal,
      );

      imagensSalvas.push(imagem);
    }

    return {
      sucesso: true,
      mensagem: `${imagensSalvas.length} imagem(ns) enviada(s) com sucesso.`,
      imagens: imagensSalvas,
    };
  } catch (error) {
    if (req.files) {
      for (const arquivo of req.files) {
        const caminho = path.join(
          __dirname,
          "..",
          "uploads",
          "imoveis",
          String(req.params.id),
          arquivo.filename,
        );

        if (fs.existsSync(caminho)) {
          fs.unlinkSync(caminho);
        }
      }
    }

    throw error;
  }
}

async function listar(imovelId) {
  return await imagensRepository.listar(imovelId);
}

async function garantirPermissaoImagem(req) {
  const imagem = await imagensRepository.buscarPorId(req.params.imagem);

  if (!imagem) {
    throw criarErro("Imagem nao encontrada.", 404);
  }

  if (String(req.usuario.perfil || "").toLowerCase() === "admin") {
    return imagem;
  }

  const proprietario = await proprietarioRepository.buscarPorUsuarioId(
    req.usuario.id,
  );

  if (!proprietario) {
    throw criarErro("Apenas proprietarios podem alterar imagens.", 403);
  }

  const imovel = await imovelRepository.buscarPorId(imagem.imovel_id);

  if (!imovel || Number(imovel.proprietario_id) !== Number(proprietario.id)) {
    throw criarErro("Este imovel nao pertence ao usuario.", 403);
  }

  return imagem;
}

async function excluir(req) {
  const imagem = await garantirPermissaoImagem(req);

  return await imagensRepository.excluir(imagem.id);
}

async function definirPrincipal(req) {
  const imagem = await garantirPermissaoImagem(req);

  if (Number(imagem.imovel_id) !== Number(req.params.id)) {
    throw criarErro("Imagem nao pertence ao imovel informado.", 400);
  }

  return await imagensRepository.definirPrincipal(imagem.id, imagem.imovel_id);
}

module.exports = {
  upload,
  listar,
  excluir,
  definirPrincipal,
};
