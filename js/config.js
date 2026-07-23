(function configurarPortaCerta(window) {
  const API_URL = "https://portacerta-production.up.railway.app";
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
    appBasePath,
    resolvePath,
  });

  window.API_URL = API_URL;
  window.API_BASE_URL = API_BASE_URL;
  window.resolvePortaCertaPath = resolvePath;
})(window);
