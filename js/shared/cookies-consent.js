(function initPortaCertaCookies() {
  const storageKey = "portaCerta_cookieConsent";
  const privacyPath =
    window.PortaCertaConfig?.resolvePath?.("pages/politica-de-privacidade/index.html") ||
    "pages/politica-de-privacidade/index.html";

  if (localStorage.getItem(storageKey)) return;

  const banner = document.createElement("div");
  banner.className = "pc-cookie-banner";
  banner.innerHTML = `
    <div class="pc-cookie-inner">
      <div>
        <h2 class="pc-cookie-title"><i class="fa-solid fa-cookie-bite"></i> Preferências de cookies</h2>
        <p class="pc-cookie-text">
          Usamos cookies necessários para manter a plataforma funcionando. Cookies opcionais ajudam a melhorar a experiência.
          Veja a <a href="${privacyPath}">Política de Privacidade</a>.
        </p>
      </div>
      <div class="pc-cookie-actions">
        <button type="button" class="pc-cookie-btn" data-cookie-reject>Recusar opcionais</button>
        <button type="button" class="pc-cookie-btn" data-cookie-customize>Personalizar</button>
        <button type="button" class="pc-cookie-btn primary" data-cookie-accept>Aceitar</button>
      </div>
    </div>
    <div class="pc-cookie-options">
      <label class="pc-cookie-option">
        <input type="checkbox" checked disabled />
        <span><strong>Necessários</strong><br />Mantêm login, segurança e funcionamento básico.</span>
      </label>
      <label class="pc-cookie-option">
        <input type="checkbox" id="pcCookieAnalytics" />
        <span><strong>Experiência</strong><br />Permitem entender uso da plataforma e melhorar fluxos.</span>
      </label>
      <div class="pc-cookie-actions">
        <button type="button" class="pc-cookie-btn primary" data-cookie-save>Salvar escolha</button>
      </div>
    </div>
  `;

  function saveConsent(optional) {
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        necessary: true,
        optional: Boolean(optional),
        saved_at: new Date().toISOString(),
      }),
    );
    banner.classList.remove("show");
    window.setTimeout(() => banner.remove(), 240);
  }

  banner.querySelector("[data-cookie-accept]")?.addEventListener("click", () => {
    saveConsent(true);
  });
  banner.querySelector("[data-cookie-reject]")?.addEventListener("click", () => {
    saveConsent(false);
  });
  banner.querySelector("[data-cookie-customize]")?.addEventListener("click", () => {
    banner.classList.toggle("customizing");
  });
  banner.querySelector("[data-cookie-save]")?.addEventListener("click", () => {
    saveConsent(Boolean(banner.querySelector("#pcCookieAnalytics")?.checked));
  });

  document.body.appendChild(banner);
  requestAnimationFrame(() => banner.classList.add("show"));
})();
