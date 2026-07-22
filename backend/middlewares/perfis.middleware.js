const db = require("../config/database");

async function carregarPerfis(req, res, next) {
  try {
    const usuarioId = req.usuario.id;

    const [[proprietario]] = await db.execute(
      `
      SELECT id
      FROM proprietarios
      WHERE usuario_id = ?
      `,
      [usuarioId],
    );

    const [[locatario]] = await db.execute(
      `
      SELECT id
      FROM locatarios
      WHERE usuario_id = ?
      `,
      [usuarioId],
    );

    req.perfis = {
      proprietario: !!proprietario,
      locatario: !!locatario,
    };

    next();
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao carregar perfis do usuário.",
    });
  }
}

module.exports = carregarPerfis;
