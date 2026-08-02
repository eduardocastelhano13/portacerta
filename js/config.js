(function configurarPortaCerta(window) {
  const API_URL = "https://portacerta-production.up.railway.app";
  const API_BASE_URL = `${API_URL}/api`;
  const PORTA_CERTA_WHATSAPP = "553498193633";
  const PORTA_CERTA_WHATSAPP_HOME_MESSAGE =
    "Ol\u00e1! Gostaria de conhecer melhor a plataforma Porta Certa e encontrar um im\u00f3vel.";
  const appBasePath = (() => {
    const pathname = window.location.pathname.replace(/\\/g, "/");
    const pagesIndex = pathname.indexOf("/pages/");

    if (pagesIndex >= 0) return pathname.slice(0, pagesIndex + 1);
    if (pathname.endsWith("/index.html")) {
      return pathname.slice(0, pathname.length - "index.html".length);
    }

    return pathname.endsWith("/") ? pathname : pathname.replace(/[^/]*$/, "");
  })();
  const currentDirectory = window.location.pathname
    .replace(/\\/g, "/")
    .replace(/[^/]*$/, "");
  const relativeDirectory = currentDirectory.startsWith(appBasePath)
    ? currentDirectory.slice(appBasePath.length)
    : "";
  const relativeRootPrefix = "../".repeat(
    relativeDirectory.split("/").filter(Boolean).length,
  );

  function resolvePath(path) {
    return `${relativeRootPrefix}${String(path || "").replace(/^\/+/, "")}`;
  }

  function getWhatsAppUrl(message = PORTA_CERTA_WHATSAPP_HOME_MESSAGE) {
    const text = encodeURIComponent(String(message || "").trim());
    return `https://wa.me/${PORTA_CERTA_WHATSAPP}${text ? `?text=${text}` : ""}`;
  }

  const DEFAULT_PUBLIC_ERROR_MESSAGE = "Algo deu errado. Tente novamente.";
  const TECHNICAL_ERROR_PATTERN =
    /(stack|sql|jwt|node|referenceerror|typeerror|syntaxerror|internal server error|erro interno|cannot get|cannot post|unexpected token|undefined|null|backend|localhost|127\.0\.0\.1|\/api\/|erro\s+\d+|erro na api|api retornou|failed to fetch|networkerror|mercado pago nao retornou|url de checkout|mp_access_token|mp_public_key|mp_webhook_secret|db_host|db_name|db_user|db_password|\.env)/i;

  function sanitizePublicMessage(message, fallback = DEFAULT_PUBLIC_ERROR_MESSAGE) {
    const text = String(message || "").trim();

    if (!text || TECHNICAL_ERROR_PATTERN.test(text)) {
      return fallback;
    }

    return text;
  }

  function getPublicErrorMessage(value, fallback = DEFAULT_PUBLIC_ERROR_MESSAGE) {
    if (value && typeof value === "object") {
      return sanitizePublicMessage(
        value.mensagem || value.message || value.erro || value.error,
        fallback,
      );
    }

    return sanitizePublicMessage(value, fallback);
  }

  function isPrivacyConsentRequired(response, payload) {
    if (Number(response?.status) !== 428) return false;

    return [
      "CONSENTIMENTO_PRIVACIDADE_NECESSARIO",
      "TERMOS_PENDENTES",
    ].includes(String(payload?.codigo || ""));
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

  window.PortaCertaConfig = Object.freeze({
    API_URL,
    API_BASE_URL,
    PORTA_CERTA_WHATSAPP,
    PORTA_CERTA_WHATSAPP_HOME_MESSAGE,
    appBasePath,
    resolvePath,
    getWhatsAppUrl,
    getPublicErrorMessage,
    isPrivacyConsentRequired,
    redirectToPrivacyConsent,
    handlePrivacyConsentRequired,
  });

  window.API_URL = API_URL;
  window.API_BASE_URL = API_BASE_URL;
  window.PORTA_CERTA_WHATSAPP = PORTA_CERTA_WHATSAPP;
  window.getPortaCertaWhatsAppUrl = getWhatsAppUrl;
  window.resolvePortaCertaPath = resolvePath;
  window.getPortaCertaPublicErrorMessage = getPublicErrorMessage;
  window.handlePortaCertaPrivacyConsentRequired =
    handlePrivacyConsentRequired;
})(window);
