require("dotenv").config({ quiet: true });

const app = require("./app");
const db = require("./config/database");
const mercadoPagoService = require("./services/mercadoPago.service");
const privacidadeRepository = require("./repositories/privacidade.repository");
const logger = require("./utils/logger");

const PORT = process.env.PORT || 3000;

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
  const obrigatoriasMercadoPago = ["MP_ACCESS_TOKEN", "MP_WEBHOOK_SECRET"];
  const variavelConfigurada = (nome) => {
    return Boolean(String(process.env[nome] || "").trim());
  };

  const faltando = obrigatorias.filter((nome) => !variavelConfigurada(nome));

  if (faltando.length) {
    throw new Error(`Variaveis obrigatorias ausentes: ${faltando.join(", ")}`);
  }

  const faltandoMercadoPago = obrigatoriasMercadoPago.filter(
    (nome) => !variavelConfigurada(nome),
  );

  if (faltandoMercadoPago.length) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        `Variaveis Mercado Pago ausentes: ${faltandoMercadoPago.join(", ")}`,
      );
    }

    logger.warn("Mercado Pago incompleto.", {
      variaveisAusentes: faltandoMercadoPago,
    });
  }

  mercadoPagoService.logStatusConfiguracao();

  if (
    process.env.NODE_ENV === "production" &&
    String(process.env.JWT_SECRET || "").length < 32
  ) {
    throw new Error("JWT_SECRET deve ter pelo menos 32 caracteres em producao.");
  }
}

async function conectarBanco() {
  const connection = await db.getConnection();
  logger.info("Banco de dados conectado.");
  connection.release();
  await privacidadeRepository.ensurePrivacidadeSchema();
  logger.info("Schema de privacidade pronto.");
}

async function iniciar() {
  try {
    validarAmbiente();
    await conectarBanco();
    app.listen(PORT, () => {
      logger.info("Servidor Porta Certa iniciado.");
    });
  } catch (error) {
    logger.error("Falha ao iniciar aplicacao.", error);
    process.exit(1);
  }
}

iniciar();
