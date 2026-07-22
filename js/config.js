(function configurarPortaCerta(window) {
  const LOCAL_BACKEND_URL = "http://localhost:3000";
  const PRODUCTION_BACKEND_URL = "https://SEU-BACKEND.up.railway.app";

  const explicitUrl =
    window.PORTA_CERTA_API_URL ||
    document.querySelector('meta[name="porta-certa-api-url"]')?.content ||
    "";

  const isLocalHost =
    ["localhost", "127.0.0.1"].includes(window.location.hostname) ||
    window.location.protocol === "file:";
  const rawApiUrl = explicitUrl || (isLocalHost ? LOCAL_BACKEND_URL : PRODUCTION_BACKEND_URL);
  const API_URL = String(rawApiUrl).replace(/\/+$/, "").replace(/\/api$/, "");
  const API_BASE_URL = `${API_URL}/api`;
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

  window.PortaCertaConfig = Object.freeze({
    API_URL,
    API_BASE_URL,
    isLocalHost,
    appBasePath,
    resolvePath,
  });

  window.API_URL = API_URL;
  window.API_BASE_URL = API_BASE_URL;
  window.resolvePortaCertaPath = resolvePath;
})(window);
