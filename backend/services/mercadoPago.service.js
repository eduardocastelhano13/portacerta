const {
  InvalidWebhookSignatureError,
  MercadoPagoConfig,
  Payment,
  Preference,
  WebhookSignatureValidator,
} = require("mercadopago");

let client = null;

function getEnv(name) {
  return String(process.env[name] || "").trim();
}

function valorPareceExemplo(value) {
  const normalized = String(value || "").trim().toLowerCase();

  return (
    !normalized ||
    normalized.includes("seu_") ||
    normalized.includes("your_") ||
    normalized.includes("example") ||
    normalized.includes("coloque_aqui") ||
    normalized === "test-access-token" ||
    normalized === "test-public-key"
  );
}

function getRequiredEnv(name) {
  const value = getEnv(name);

  if (valorPareceExemplo(value)) {
    const error = new Error(
      name === "MP_ACCESS_TOKEN"
        ? "MP_ACCESS_TOKEN nao configurado"
        : `Variavel obrigatoria ausente: ${name}`,
    );
    error.status = 500;
    error.codigo = "ERRO_CONFIGURACAO_MERCADO_PAGO";
    throw error;
  }

  return value;
}

function getMercadoPagoEnvironment() {
  return (
    getEnv("MP_ENVIRONMENT") ||
    (process.env.NODE_ENV === "production" ? "production" : "test")
  ).toLowerCase();
}

function getPublicKey() {
  return getEnv("MP_PUBLIC_KEY");
}

function getMercadoPagoClient() {
  if (!client) {
    const accessToken = getRequiredEnv("MP_ACCESS_TOKEN").trim();

    client = new MercadoPagoConfig({
      accessToken,
      options: { timeout: 10000 },
    });
  }

  return client;
}

function getPreferenceClient() {
  return new Preference(getMercadoPagoClient());
}

function getPaymentClient() {
  return new Payment(getMercadoPagoClient());
}

function getFrontendUrl() {
  return getEnv("FRONTEND_URL").replace(/\/$/, "");
}

function getBackendUrl() {
  return getEnv("BACKEND_URL").replace(/\/$/, "");
}

function validarUrlPublica(name, value) {
  let parsed;

  try {
    parsed = new URL(value);
  } catch (error) {
    const configError = new Error(`${name} deve ser uma URL publica valida.`);
    configError.status = 500;
    configError.codigo = "ERRO_CONFIGURACAO_MERCADO_PAGO";
    throw configError;
  }

  const hostname = parsed.hostname.toLowerCase();
  const isLocal =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname.endsWith(".local");

  if (parsed.protocol !== "https:" || isLocal) {
    const error = new Error(
      `${name} deve usar um dominio publico HTTPS para o Checkout Pro.`,
    );
    error.status = 500;
    error.codigo = "ERRO_CONFIGURACAO_MERCADO_PAGO";
    throw error;
  }

  return value.replace(/\/$/, "");
}

function getPublicFrontendUrl() {
  return validarUrlPublica("FRONTEND_URL", getFrontendUrl());
}

function getPublicBackendUrl() {
  return validarUrlPublica("BACKEND_URL", getBackendUrl());
}

function validarConfiguracaoCheckout() {
  console.log("Diagnóstico Mercado Pago:", {
    tokenConfigurado: Boolean(process.env.MP_ACCESS_TOKEN?.trim()),
    publicKeyConfigurada: Boolean(process.env.MP_PUBLIC_KEY?.trim()),
    ambiente: process.env.MP_ENVIRONMENT,
    frontendUrl: process.env.FRONTEND_URL,
    backendUrl: process.env.BACKEND_URL,
  });

  try {
    getRequiredEnv("MP_ACCESS_TOKEN");
    getPublicFrontendUrl();
    getPublicBackendUrl();

    return {
      configurado: true,
      ambiente: getMercadoPagoEnvironment(),
    };
  } catch (error) {
    console.error("Falha na configuração do Mercado Pago:", {
      message: error.message,
      etapa: "validar_configuracao_checkout",
    });

    throw error;
  }
}

function diagnosticarSdk() {
  const tokenConfigurado = !valorPareceExemplo(getEnv("MP_ACCESS_TOKEN"));
  const publicKeyConfigurada = !valorPareceExemplo(getPublicKey());

  return {
    sucesso: true,
    configurado: tokenConfigurado,
    public_key_configurada: publicKeyConfigurada,
    ambiente: getMercadoPagoEnvironment(),
    sdk: {
      MercadoPagoConfig: typeof MercadoPagoConfig === "function",
      Preference: typeof Preference === "function",
      Payment: typeof Payment === "function",
    },
  };
}

function logStatusConfiguracao() {
  const diagnostico = diagnosticarSdk();

  if (!diagnostico.configurado) {
    console.warn(
      "Mercado Pago nao configurado: defina MP_ACCESS_TOKEN no arquivo .env.",
    );
    return diagnostico;
  }

  console.log(`Mercado Pago configurado em ambiente de ${diagnostico.ambiente}.`);
  return diagnostico;
}

async function criarPreferencia(body, idempotencyKey) {
  const preference = getPreferenceClient();

  try {
    const resultado = await preference.create({
      body,
      requestOptions: {
        idempotencyKey,
      },
    });

    if (
      !resultado?.id ||
      (!resultado?.init_point && !resultado?.sandbox_init_point)
    ) {
      const error = new Error(
        "Mercado Pago nao retornou preference id ou URL de checkout.",
      );
      error.status = 502;
      throw error;
    }

    return resultado;
  } catch (error) {
    error.etapa = error.etapa || "mercado_pago_preferencia";
    error.codigo = error.codigo || "ERRO_CRIAR_PREFERENCIA";
    throw error;
  }
}

async function consultarPagamento(paymentId) {
  const payment = getPaymentClient();

  return payment.get({ id: paymentId });
}

function validarAssinaturaWebhook(req) {
  const secret = getEnv("MP_WEBHOOK_SECRET");

  if (!secret) return true;

  const xSignature = req.headers["x-signature"];
  const xRequestId = req.headers["x-request-id"];
  const dataId = req.query["data.id"] || req.query.data_id || req.body?.data?.id;

  if (!xSignature || !xRequestId || !dataId) {
    return false;
  }

  try {
    WebhookSignatureValidator.validate({
      xSignature,
      xRequestId,
      dataId,
      secret,
    });

    return true;
  } catch (error) {
    if (error instanceof InvalidWebhookSignatureError) {
      return false;
    }

    throw error;
  }
}

module.exports = {
  consultarPagamento,
  criarPreferencia,
  diagnosticarSdk,
  getBackendUrl,
  getFrontendUrl,
  getMercadoPagoClient,
  getMercadoPagoEnvironment,
  getPaymentClient,
  getPreferenceClient,
  getPublicBackendUrl,
  getPublicFrontendUrl,
  getPublicKey,
  logStatusConfiguracao,
  validarAssinaturaWebhook,
  validarConfiguracaoCheckout,
};
