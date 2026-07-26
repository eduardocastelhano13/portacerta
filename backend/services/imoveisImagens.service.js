const fs = require("fs");
const path = require("path");
const imagensRepository = require("../repositories/imoveisImagens.repository");
const imovelRepository = require("../repositories/imoveis.repository");
const proprietarioRepository = require("../repositories/proprietarios.repository");
const { arquivoPareceImagem } = require("../utils/fileSecurity");

function criarErro(mensagem, status = 400) {
  const erro = new Error(mensagem);
  erro.status = status;
  erro.expose = status < 500;
  return erro;
}

function resolverCaminhoImagem(imovelId, arquivo) {
  const baseDir = path.resolve(__dirname, "..", "uploads", "imoveis");
  const caminho = path.resolve(baseDir, String(imovelId), path.basename(arquivo));

  if (!caminho.startsWith(`${baseDir}${path.sep}`)) {
    throw criarErro("Arquivo invalido.", 400);
  }

  return caminho;
}

function removerArquivoImagem(imovelId, arquivo) {
  if (!arquivo) return;

  const caminho = resolverCaminhoImagem(imovelId, arquivo);

  if (fs.existsSync(caminho)) {
    fs.unlinkSync(caminho);
  }
}

async function upload(req) {
  try {
    if (!req.files?.length) {
      throw criarErro("Envie pelo menos uma imagem.", 400);
    }

    const perfil = String(req.usuario?.perfil || "").toLowerCase();
    const isAdmin = perfil === "admin";
    const proprietario = isAdmin
      ? null
      : await proprietarioRepository.buscarPorUsuarioId(req.usuario.id);

    if (!isAdmin && !proprietario) {
      throw criarErro("Apenas proprietarios podem enviar imagens.", 403);
    }

    const imovel = await imovelRepository.buscarPorId(req.params.id);

    if (!imovel) {
      throw criarErro("Imovel nao encontrado.", 404);
    }

    if (!isAdmin && imovel.proprietario_id !== proprietario.id) {
      throw criarErro("Este imovel nao pertence ao usuario.", 403);
    }

    const quantidadeAtual = await imagensRepository.contarImagens(
      req.params.id,
    );
    const quantidadeNovas = req.files.length;

    if (quantidadeAtual + quantidadeNovas > 20) {
      throw criarErro("Cada imovel pode possuir no maximo 20 imagens.", 400);
    }

    const arquivoInvalido = req.files.find(
      (file) => !arquivoPareceImagem(file.path, file.mimetype),
    );

    if (arquivoInvalido) {
      throw criarErro("Arquivo de imagem invalido.", 400);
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
        try {
          removerArquivoImagem(req.params.id, arquivo.filename);
        } catch (cleanupError) {
          void cleanupError;
        }
      }
    }

    throw error;
  }
}

async function listar(imovelId) {
  return imagensRepository.listar(imovelId);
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
  const resultado = await imagensRepository.excluir(imagem.id);

  removerArquivoImagem(imagem.imovel_id, imagem.arquivo);

  return resultado;
}

async function definirPrincipal(req) {
  const imagem = await garantirPermissaoImagem(req);

  if (Number(imagem.imovel_id) !== Number(req.params.id)) {
    throw criarErro("Imagem nao pertence ao imovel informado.", 400);
  }

  return imagensRepository.definirPrincipal(imagem.id, imagem.imovel_id);
}

module.exports = {
  upload,
  listar,
  excluir,
  definirPrincipal,
};
