const repository = require("../repositories/locatarios.repository");

async function listarTodos(req, res) {
  try {
    res.json(await repository.listarTodos());
  } catch (e) {
    res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao listar locatários.",
    });
  }
}

async function buscarPorId(req, res) {
  try {
    const locatario = await repository.buscarPorId(req.params.id);

    if (!locatario) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Locatário não encontrado.",
      });
    }

    res.json(locatario);
  } catch (e) {
    res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao buscar locatário.",
    });
  }
}

async function atualizar(req, res) {
  try {
    res.json(await repository.atualizar(req.params.id, req.body));
  } catch (e) {
    res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao atualizar locatário.",
    });
  }
}

async function excluir(req, res) {
  try {
    res.json(await repository.excluir(req.params.id));
  } catch (e) {
    res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao excluir locatário.",
    });
  }
}

module.exports = {
  listarTodos,
  buscarPorId,
  atualizar,
  excluir,
};
