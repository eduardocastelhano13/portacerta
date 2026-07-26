const imagensService = require("../services/imoveisImagens.service");
const { publicErrorMessage } = require("../utils/publicErrors");

function mensagemPublica(error, fallback) {
  return publicErrorMessage(error, fallback);
}

function getBaseUrl(req) {
  return `${req.protocol}://${req.get("host")}`;
}

function normalizarImagem(req, imagem) {
  if (!imagem || typeof imagem !== "object") return imagem;

  const imovelId = imagem.imovel_id || req.params.id;
  const arquivo = imagem.arquivo;
  const rawUrl =
    imagem.url ||
    imagem.arquivo_url ||
    (arquivo ?`/uploads/imoveis/${imovelId}/${arquivo}` : "");

  if (!rawUrl) return imagem;

  const url = String(rawUrl).replace(/\\/g, "/");
  const absoluteUrl = /^https?:\/\//i.test(url)
    ?url
    : `${getBaseUrl(req)}${url.startsWith("/") ?"" : "/"}${url}`;

  return {
    ...imagem,
    imovel_id: Number(imovelId),
    principal: Boolean(imagem.principal),
    url: absoluteUrl,
    arquivo_url: absoluteUrl,
  };
}

function normalizarImagens(req, imagens) {
  return imagens.map((imagem) => normalizarImagem(req, imagem));
}

async function upload(req, res) {
  try {
    const resultado = await imagensService.upload(req);

    return res.status(201).json({
      ...resultado,
      imagens: normalizarImagens(req, resultado.imagens || []),
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao enviar imagens."),
    });
  }
}

async function listar(req, res) {
  try {
    const imagens = await imagensService.listar(req.params.id);

    return res.json(normalizarImagens(req, imagens));
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao listar imagens."),
    });
  }
}

async function excluir(req, res) {
  try {
    const resultado = await imagensService.excluir(req);

    return res.json(resultado);
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao excluir imagem."),
    });
  }
}

async function principal(req, res) {
  try {
    const resultado = await imagensService.definirPrincipal(req);

    return res.json(resultado);
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao definir imagem principal."),
    });
  }
}

module.exports = {
  upload,
  listar,
  excluir,
  principal,
};
