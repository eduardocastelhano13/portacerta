const db = require("../config/database");
const pagamentosService = require("../services/pagamentos.service");

async function main() {
  const resultado =
    await pagamentosService.garantirMensalidadesTodosContratosGeraveis();

  console.log("Mensalidades garantidas com sucesso.", resultado || "");
}

main()
  .catch((error) => {
    console.error("Erro ao garantir mensalidades.", {
      message: error?.message,
      code: error?.code,
      status: error?.status,
    });
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.end();
  });
