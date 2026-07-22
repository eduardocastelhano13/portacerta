const favoritosRepository = require("../repositories/favoritos.repository");
const imoveisRepository = require("../repositories/imoveis.repository");

function getBaseUrl(req) {
  return `${req.protocol}://${req.get("host")}`;
}

async function listar(req, res) {
  try {
    const favoritos = await favoritosRepository.listarPorUsuario(
      req.usuario.id,
      getBaseUrl(req),
    );

    return res.json(favoritos);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao listar favoritos.",
    });
  }
}

async function adicionar(req, res) {
  try {
    const imovelId = req.body.imovel_id || req.body.imovelId;

    if (!imovelId) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Informe o imóvel para favoritar.",
      });
    }

    const imovel = await imoveisRepository.buscarPorId(imovelId);

    if (!imovel) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Imóvel não encontrado.",
      });
    }

    const id = await favoritosRepository.adicionar(req.usuario.id, imovelId);

    return res.status(201).json({
      sucesso: true,
      mensagem: "Imóvel adicionado aos favoritos.",
      id,
    });
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao adicionar favorito.",
    });
  }
}

async function remover(req, res) {
  try {
    const removidos = await favoritosRepository.remover(
      req.params.id,
      req.usuario.id,
    );

    if (!removidos) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Favorito não encontrado.",
      });
    }

    return res.json({
      sucesso: true,
      mensagem: "Favorito removido com sucesso.",
    });
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao remover favorito.",
    });
  }
}

module.exports = {
  listar,
  adicionar,
  remover,
};
