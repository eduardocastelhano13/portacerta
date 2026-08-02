(function configurarPortaCerta(window) {
  var API_URL = "https://portacerta-production.up.railway.app";
  var API_BASE_URL = API_URL + "/api";
  var PORTA_CERTA_WHATSAPP = "553498193633";
  var PORTA_CERTA_WHATSAPP_HOME_MESSAGE =
    "Ol\u00e1! Gostaria de conhecer melhor a plataforma Porta Certa e encontrar um im\u00f3vel.";

  function startsWith(value, search) {
    return String(value || "").indexOf(search) === 0;
  }

  function endsWith(value, search) {
    value = String(value || "");
    return value.slice(-search.length) === search;
  }

  function repeatText(text, times) {
    var result = "";
    for (var index = 0; index < times; index += 1) {
      result += text;
    }
    return result;
  }

  var pathname = window.location.pathname.replace(/\\/g, "/");
  var pagesIndex = pathname.indexOf("/pages/");
  var appBasePath = "";

  if (pagesIndex >= 0) {
    appBasePath = pathname.slice(0, pagesIndex + 1);
  } else if (endsWith(pathname, "/index.html")) {
    appBasePath = pathname.slice(0, pathname.length - "index.html".length);
  } else {
    appBasePath = endsWith(pathname, "/")
      ? pathname
      : pathname.replace(/[^/]*$/, "");
  }

  var currentDirectory = window.location.pathname
    .replace(/\\/g, "/")
    .replace(/[^/]*$/, "");
  var relativeDirectory = startsWith(currentDirectory, appBasePath)
    ? currentDirectory.slice(appBasePath.length)
    : "";
  var relativeRootPrefix = repeatText(
    "../",
    relativeDirectory.split("/").filter(Boolean).length
  );

  function resolvePath(path) {
    return relativeRootPrefix + String(path || "").replace(/^\/+/, "");
  }

  function getWhatsAppUrl(message) {
    var rawMessage =
      typeof message === "undefined" ? PORTA_CERTA_WHATSAPP_HOME_MESSAGE : message;
    var text = encodeURIComponent(String(rawMessage || "").trim());
    return (
      "https://wa.me/" +
      PORTA_CERTA_WHATSAPP +
      (text ? "?text=" + text : "")
    );
  }

  var DEFAULT_PUBLIC_ERROR_MESSAGE = "Algo deu errado. Tente novamente.";
  var TECHNICAL_ERROR_PATTERN =
    /(stack|sql|jwt|node|referenceerror|typeerror|syntaxerror|internal server error|erro interno|cannot get|cannot post|unexpected token|undefined|null|backend|localhost|127\.0\.0\.1|\/api\/|erro\s+\d+|erro na api|api retornou|failed to fetch|networkerror|mercado pago nao retornou|url de checkout|mp_access_token|mp_public_key|mp_webhook_secret|db_host|db_name|db_user|db_password|\.env)/i;

  function sanitizePublicMessage(message, fallback) {
    var fallbackMessage = fallback || DEFAULT_PUBLIC_ERROR_MESSAGE;
    var text = String(message || "").trim();

    if (!text || TECHNICAL_ERROR_PATTERN.test(text)) {
      return fallbackMessage;
    }

    return text;
  }

  function getPublicErrorMessage(value, fallback) {
    var fallbackMessage = fallback || DEFAULT_PUBLIC_ERROR_MESSAGE;

    if (value && typeof value === "object") {
      return sanitizePublicMessage(
        value.mensagem || value.message || value.erro || value.error,
        fallbackMessage
      );
    }

    return sanitizePublicMessage(value, fallbackMessage);
  }

  function isPrivacyConsentRequired(response, payload) {
    if (Number(response && response.status) !== 428) return false;

    var codigo = String((payload && payload.codigo) || "");
    return (
      codigo === "CONSENTIMENTO_PRIVACIDADE_NECESSARIO" ||
      codigo === "TERMOS_PENDENTES"
    );
  }

  function redirectToPrivacyConsent() {
    if (window.redirecionandoParaPrivacidade) return true;

    window.redirecionandoParaPrivacidade = true;
    window.location.href = resolvePath("pages/privacidade/aceite/index.html");
    return true;
  }

  function handlePrivacyConsentRequired(response, payload) {
    if (!isPrivacyConsentRequired(response, payload)) return false;
    return redirectToPrivacyConsent();
  }

  var portaCertaConfig = {
    API_URL: API_URL,
    API_BASE_URL: API_BASE_URL,
    PORTA_CERTA_WHATSAPP: PORTA_CERTA_WHATSAPP,
    PORTA_CERTA_WHATSAPP_HOME_MESSAGE: PORTA_CERTA_WHATSAPP_HOME_MESSAGE,
    appBasePath: appBasePath,
    resolvePath: resolvePath,
    getWhatsAppUrl: getWhatsAppUrl,
    getPublicErrorMessage: getPublicErrorMessage,
    isPrivacyConsentRequired: isPrivacyConsentRequired,
    redirectToPrivacyConsent: redirectToPrivacyConsent,
    handlePrivacyConsentRequired: handlePrivacyConsentRequired
  };

  window.PortaCertaConfig = Object.freeze
    ? Object.freeze(portaCertaConfig)
    : portaCertaConfig;

  window.API_URL = API_URL;
  window.API_BASE_URL = API_BASE_URL;
  window.PORTA_CERTA_WHATSAPP = PORTA_CERTA_WHATSAPP;
  window.getPortaCertaWhatsAppUrl = getWhatsAppUrl;
  window.resolvePortaCertaPath = resolvePath;
  window.getPortaCertaPublicErrorMessage = getPublicErrorMessage;
  window.handlePortaCertaPrivacyConsentRequired =
    handlePrivacyConsentRequired;
})(window);
