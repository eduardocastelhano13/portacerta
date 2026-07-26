const privacidadeService = require("../services/privacidade.service");
const { publicErrorMessage } = require("../utils/publicErrors");

function erroPublico(error, fallback = "Erro ao processar a solicitacao.") {
  return publicErrorMessage(error, fallback);
}

async function termosStatus(req, res) {
  try {
    const status = await privacidadeService.statusTermos(req.usuario.id);
    return res.json(status);
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: erroPublico(error),
    });
  }
}

async function aceitarTermos(req, res) {
  try {
    const resultado = await privacidadeService.aceitarTermos(req);
    return res.json({
      ...resultado,
      mensagem: "Termos aceitos com sucesso.",
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: erroPublico(error),
    });
  }
}

async function exportarMeusDados(req, res) {
  try {
    const dados = await privacidadeService.exportarMeusDados(req);

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="porta-certa-meus-dados-${req.usuario.id}.json"`,
    );

    return res.status(200).send(JSON.stringify(dados, null, 2));
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: erroPublico(error, "Erro ao exportar seus dados."),
    });
  }
}

async function excluirMinhaConta(req, res) {
  try {
    const resultado = await privacidadeService.excluirMinhaConta(req);
    return res.json(resultado);
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: erroPublico(error, "Erro ao excluir sua conta."),
    });
  }
}

module.exports = {
  termosStatus,
  aceitarTermos,
  exportarMeusDados,
  excluirMinhaConta,
};

