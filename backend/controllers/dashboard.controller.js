const dashboardRepository = require("../repositories/dashboard.repository");

async function stats(req, res) {
  try {
    const dados = await dashboardRepository.buscarStats();

    return res.json(dados);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar estatísticas.",
    });
  }
}

async function locatario(req, res) {
  try {
    const dados = await dashboardRepository.buscarStatsLocatario(req.usuario.id);

    return res.json(dados);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar dashboard.",
    });
  }
}

module.exports = {
  stats,
  locatario,
};
