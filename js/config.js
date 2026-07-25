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

  window.PortaCertaConfig = Object.freeze({
    API_URL,
    API_BASE_URL,
    PORTA_CERTA_WHATSAPP,
    PORTA_CERTA_WHATSAPP_HOME_MESSAGE,
    appBasePath,
    resolvePath,
    getWhatsAppUrl,
  });

  window.API_URL = API_URL;
  window.API_BASE_URL = API_BASE_URL;
  window.PORTA_CERTA_WHATSAPP = PORTA_CERTA_WHATSAPP;
  window.getPortaCertaWhatsAppUrl = getWhatsAppUrl;
  window.resolvePortaCertaPath = resolvePath;
})(window);
