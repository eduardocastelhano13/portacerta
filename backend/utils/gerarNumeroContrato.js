const db = require("../config/database");

async function gerarNumeroContrato() {
  const ano = new Date().getFullYear();

  const [rows] = await db.execute(
    `
        SELECT numero_contrato
        FROM contratos
        WHERE numero_contrato LIKE ?
        ORDER BY id DESC
        LIMIT 1
        `,
    [`PC-${ano}-%`],
  );

  if (rows.length === 0) {
    return `PC-${ano}-000001`;
  }

  const ultimoNumero = rows[0].numero_contrato;

  const sequencia = parseInt(ultimoNumero.split("-")[2]) + 1;

  const numeroFormatado = String(sequencia).padStart(6, "0");

  return `PC-${ano}-${numeroFormatado}`;
}

module.exports = gerarNumeroContrato;
