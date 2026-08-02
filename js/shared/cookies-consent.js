(function initPortaCertaCookies() {
  var storageKey = "portaCerta_cookieConsent";
  var privacyPath = "pages/politica-de-privacidade/index.html";

  if (
    window.PortaCertaConfig &&
    typeof window.PortaCertaConfig.resolvePath === "function"
  ) {
    privacyPath = window.PortaCertaConfig.resolvePath(
      "pages/politica-de-privacidade/index.html"
    );
  }

  try {
    if (localStorage.getItem(storageKey)) return;
  } catch (error) {
    return;
  }

  var banner = document.createElement("div");
  banner.className = "pc-cookie-banner";
  banner.innerHTML =
    '<div class="pc-cookie-inner">' +
    "<div>" +
    '<h2 class="pc-cookie-title"><i class="fa-solid fa-cookie-bite"></i> Prefer\u00eancias de cookies</h2>' +
    '<p class="pc-cookie-text">' +
    "Usamos cookies necess\u00e1rios para manter a plataforma funcionando. Cookies opcionais ajudam a melhorar a experi\u00eancia. " +
    'Veja a <a href="' +
    privacyPath +
    '">Pol\u00edtica de Privacidade</a>.' +
    "</p>" +
    "</div>" +
    '<div class="pc-cookie-actions">' +
    '<button type="button" class="pc-cookie-btn" data-cookie-reject>Recusar opcionais</button>' +
    '<button type="button" class="pc-cookie-btn" data-cookie-customize>Personalizar</button>' +
    '<button type="button" class="pc-cookie-btn primary" data-cookie-accept>Aceitar</button>' +
    "</div>" +
    "</div>" +
    '<div class="pc-cookie-options">' +
    '<label class="pc-cookie-option">' +
    '<input type="checkbox" checked disabled />' +
    "<span><strong>Necess\u00e1rios</strong><br />Mant\u00eam login, seguran\u00e7a e funcionamento b\u00e1sico.</span>" +
    "</label>" +
    '<label class="pc-cookie-option">' +
    '<input type="checkbox" id="pcCookieAnalytics" />' +
    "<span><strong>Experi\u00eancia</strong><br />Permitem entender uso da plataforma e melhorar fluxos.</span>" +
    "</label>" +
    '<div class="pc-cookie-actions">' +
    '<button type="button" class="pc-cookie-btn primary" data-cookie-save>Salvar escolha</button>' +
    "</div>" +
    "</div>";

  function saveConsent(optional) {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          necessary: true,
          optional: Boolean(optional),
          saved_at: new Date().toISOString()
        })
      );
    } catch (error) {
      return;
    }

    banner.classList.remove("show");
    window.setTimeout(function removeBanner() {
      if (banner.parentNode) {
        banner.parentNode.removeChild(banner);
      }
    }, 240);
  }

  var acceptButton = banner.querySelector("[data-cookie-accept]");
  var rejectButton = banner.querySelector("[data-cookie-reject]");
  var customizeButton = banner.querySelector("[data-cookie-customize]");
  var saveButton = banner.querySelector("[data-cookie-save]");

  if (acceptButton) {
    acceptButton.addEventListener("click", function aceitarCookies() {
      saveConsent(true);
    });
  }

  if (rejectButton) {
    rejectButton.addEventListener("click", function recusarCookies() {
      saveConsent(false);
    });
  }

  if (customizeButton) {
    customizeButton.addEventListener("click", function personalizarCookies() {
      banner.classList.toggle("customizing");
    });
  }

  if (saveButton) {
    saveButton.addEventListener("click", function salvarCookies() {
      var analyticsInput = banner.querySelector("#pcCookieAnalytics");
      saveConsent(Boolean(analyticsInput && analyticsInput.checked));
    });
  }

  document.body.appendChild(banner);

  var agendarAnimacao =
    window.requestAnimationFrame ||
    function agendarComTimeout(callback) {
      return window.setTimeout(callback, 16);
    };

  agendarAnimacao(function mostrarBannerCookies() {
    banner.classList.add("show");
  });
})();
