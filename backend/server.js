require("dotenv").config();

const app = require("./app");

const PORT = process.env.PORT || 3000;
const db = require("./config/database");
const mercadoPagoService = require("./services/mercadoPago.service");
const privacidadeRepository = require("./repositories/privacidade.repository");

function validarAmbiente() {
  const obrigatorias = [
    "DB_HOST",
    "DB_PORT",
    "DB_USER",
    "DB_PASSWORD",
    "DB_NAME",
    "JWT_SECRET",
    "FRONTEND_URL",
    "BACKEND_URL",
  ];
  const obrigatoriasMercadoPago = [
    "MP_ACCESS_TOKEN",
  ];
  const variavelConfigurada = (nome) => {
    if (nome === "DB_PASSWORD") {
      return Object.prototype.hasOwnProperty.call(process.env, nome);
    }

    return Boolean(String(process.env[nome] || "").trim());
  };

  const faltando = obrigatorias.filter((nome) => !variavelConfigurada(nome));

  if (faltando.length) {
    throw new Error(
      `Variáveis obrigatórias ausentes: ${faltando.join(", ")}`,
    );
  }

  const faltandoMercadoPago = obrigatoriasMercadoPago.filter(
    (nome) => !process.env[nome],
  );

  if (faltandoMercadoPago.length) {
    console.warn(
      `Mercado Pago incompleto: configure ${faltandoMercadoPago.join(", ")} no .env para habilitar pagamentos.`,
    );
  }

  mercadoPagoService.logStatusConfiguracao();

  if (
    process.env.NODE_ENV === "production" &&
    String(process.env.JWT_SECRET || "").length < 32
  ) {
    throw new Error("JWT_SECRET deve ter pelo menos 32 caracteres em produção.");
  }
}

async function conectarBanco() {
  try {
    const connection = await db.getConnection();
    console.log("✅ Banco de dados conectado com sucesso!");
    connection.release();
    await privacidadeRepository.ensurePrivacidadeSchema();
    console.log("LGPD: schema de privacidade pronto.");
  } catch (error) {
    console.error("❌ Erro ao conectar ao banco:", error.message);
  }
}

validarAmbiente();
conectarBanco();
app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
});
