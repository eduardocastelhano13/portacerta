const DEFAULT_PUBLIC_MESSAGE = "Algo deu errado. Tente novamente.";

const TECHNICAL_MESSAGE_PATTERN =
  /(stack|sql|jwt|node|referenceerror|typeerror|syntaxerror|internal server error|cannot get|cannot post|unexpected token|undefined|null|backend url|mp_access_token|mp_public_key|mp_webhook_secret|db_host|db_name|db_user|db_password|localhost|127\.0\.0\.1|\/users\/|\\users\\|\/backend\/|\\backend\\)/i;

function sanitizePublicMessage(message, fallback = DEFAULT_PUBLIC_MESSAGE) {
  const text = String(message || "").trim();

  if (!text || TECHNICAL_MESSAGE_PATTERN.test(text)) {
    return fallback;
  }

  return text;
}

function publicErrorMessage(error, fallback = DEFAULT_PUBLIC_MESSAGE) {
  const status = Number(error?.status || 500);

  if (status >= 500 || error?.expose === false) {
    return fallback;
  }

  return sanitizePublicMessage(error?.message, fallback);
}

function sendError(res, error, fallback = DEFAULT_PUBLIC_MESSAGE) {
  const status = Number(error?.status || 500);

  return res.status(status >= 400 && status < 600 ? status : 500).json({
    sucesso: false,
    mensagem: publicErrorMessage(error, fallback),
  });
}

module.exports = {
  DEFAULT_PUBLIC_MESSAGE,
  publicErrorMessage,
  sanitizePublicMessage,
  sendError,
};
