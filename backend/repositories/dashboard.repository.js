const db = require("../config/database");

async function buscarStats() {
  const [[imoveis]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM imoveis
  `);

  const [[proprietarios]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM usuarios
    WHERE perfil = 'proprietario'
  `);

  const [[usuarios]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM usuarios
    WHERE perfil IN ('usuario', 'locatario')
  `);

  const [[visitasRealizadas]] = await db.execute(`
    SELECT COUNT(*) AS total
    FROM visitas
    WHERE status IN ('REALIZADA', 'CONCLUIDA')
  `);

  return {
    totalImoveis: Number(imoveis.total || 0),
    totalProprietarios: Number(proprietarios.total || 0),
    totalUsuarios: Number(usuarios.total || 0),
    visitasRealizadas: Number(visitasRealizadas.total || 0),
  };
}

async function buscarStatsUsuario(usuarioId) {
  const [[locatario]] = await db.execute(
    `
    SELECT id
    FROM locatarios
    WHERE usuario_id = ?
    `,
    [usuarioId],
  );

  const locatarioId = locatario?.id || 0;

  const [[visitas]] = await db.execute(
    `
    SELECT COUNT(*) AS total
    FROM visitas
    WHERE id_locatario = ?
      AND status IN ('PENDENTE', 'APROVADA', 'AGUARDANDO_PAGAMENTO', 'VISITA_LIBERADA')
    `,
    [locatarioId],
  );

  const [[favoritos]] = await db.execute(
    `
    SELECT COUNT(*) AS total
    FROM favoritos
    WHERE usuario_id = ?
    `,
    [usuarioId],
  );

  const [[contratos]] = await db.execute(
    `
    SELECT COUNT(*) AS total
    FROM contratos
    WHERE id_locatario = ?
      AND status = 'ativo'
    `,
    [locatarioId],
  );

  const [[ultimaAtividade]] = await db.execute(
    `
    SELECT MAX(data_evento) AS data
    FROM (
      SELECT data_solicitacao AS data_evento
      FROM visitas
      WHERE id_locatario = ?
      UNION ALL
      SELECT criado_em AS data_evento
      FROM favoritos
      WHERE usuario_id = ?
      UNION ALL
      SELECT criado_em AS data_evento
      FROM contratos
      WHERE id_locatario = ?
    ) atividades
    `,
    [locatarioId, usuarioId, locatarioId],
  );

  return {
    visitasAgendadas: Number(visitas.total || 0),
    imoveisFavoritos: Number(favoritos.total || 0),
    contratosAtivos: Number(contratos.total || 0),
    ultimaAtividade: ultimaAtividade.data || null,
  };
}

module.exports = {
  buscarStats,
  buscarStatsUsuario,
};
