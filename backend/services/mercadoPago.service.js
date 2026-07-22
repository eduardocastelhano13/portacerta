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
        ? "Mercado Pago nao configurado: defina MP_ACCESS_TOKEN no arquivo .env."
        : `Variavel obrigatoria ausente: ${name}`,
    );
    error.status = 500;
    throw error;
  }

  return value;
}

function getMercadoPagoEnvironment() {
  return getEnv("MP_ENVIRONMENT") || "test";
}

function getPublicKey() {
  return getEnv("MP_PUBLIC_KEY");
}

function getMercadoPagoClient() {
  if (!client) {
    client = new MercadoPagoConfig({
      accessToken: getRequiredEnv("MP_ACCESS_TOKEN"),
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
  return getRequiredEnv("FRONTEND_URL").replace(/\/$/, "");
}

function getBackendUrl() {
  return getRequiredEnv("BACKEND_URL").replace(/\/$/, "");
}

function validarUrlPublica(name, value) {
  let parsed;

  try {
    parsed = new URL(value);
  } catch (error) {
    const configError = new Error(`${name} deve ser uma URL publica valida.`);
    configError.status = 500;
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
  getRequiredEnv("MP_ACCESS_TOKEN");
  getPublicFrontendUrl();
  getPublicBackendUrl();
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

  return preference.create({
    body,
    requestOptions: {
      idempotencyKey,
    },
  });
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
