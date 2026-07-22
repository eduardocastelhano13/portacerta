(function () {
  const FORMSPREE_ENDPOINT = "https://formspree.io/f/xojgwvor";
  const AUTO_CLOSE_SUCCESS_DELAY = 3200;
  let lastFocusedElement = null;

  function createIcon(name, style = "fa-solid") {
    const icon = document.createElement("i");
    icon.className = `${style} ${name}`;
    icon.setAttribute("aria-hidden", "true");
    return icon;
  }

  function ensureBugReport() {
    if (document.getElementById("bugReportButton")) return;

    const button = document.createElement("button");
    button.id = "bugReportButton";
    button.className = "bug-report-button";
    button.type = "button";
    button.setAttribute("aria-label", "Reportar bug");
    button.append(createIcon("fa-bug"));

    const label = document.createElement("span");
    label.textContent = "Reportar bug";
    button.append(label);

    const overlay = document.createElement("div");
    overlay.id = "bugReportOverlay";
    overlay.className = "bug-report-overlay";
    overlay.hidden = true;
    overlay.innerHTML = `
      <section class="bug-report-modal" role="dialog" aria-modal="true" aria-labelledby="bugReportTitle" aria-describedby="bugReportDescriptionText">
        <div class="bug-report-header">
          <div>
            <h2 id="bugReportTitle">Reportar um problema</h2>
            <p id="bugReportDescriptionText">Encontrou algum problema ou deseja sugerir uma melhoria? Sua mensagem ser&aacute; enviada diretamente para a equipe do Porta Certa.</p>
          </div>
          <button class="bug-report-close" type="button" data-bug-close aria-label="Fechar">
            <i class="fa-solid fa-xmark" aria-hidden="true"></i>
          </button>
        </div>
        <form class="bug-report-form" id="bugReportForm" action="${FORMSPREE_ENDPOINT}" method="POST" novalidate>
          <div class="bug-report-grid">
            <div class="bug-report-field">
              <label for="bugReportName">Nome</label>
              <input id="bugReportName" name="nome" type="text" autocomplete="name" placeholder="Seu nome" data-fs-field />
              <small class="bug-report-error" aria-live="polite"></small>
            </div>
            <div class="bug-report-field">
              <label for="bugReportEmail">E-mail</label>
              <input id="bugReportEmail" name="email" type="email" autocomplete="email" placeholder="voce@email.com" data-fs-field />
              <small class="bug-report-error" aria-live="polite"></small>
            </div>
          </div>
          <div class="bug-report-field">
            <label for="bugReportPage">P&aacute;gina atual</label>
            <input id="bugReportPage" name="pagina" type="text" readonly data-fs-field />
            <small class="bug-report-error" aria-live="polite"></small>
          </div>
          <div class="bug-report-grid">
            <div class="bug-report-field">
              <label for="bugReportType">Tipo do problema</label>
              <select id="bugReportType" name="tipo" required data-fs-field>
                <option value="">Selecione</option>
                <option value="Bug">Bug</option>
                <option value="Erro visual">Erro visual</option>
                <option value="Funcionalidade">Funcionalidade</option>
                <option value="Sugest&atilde;o">Sugest&atilde;o</option>
                <option value="Outro">Outro</option>
              </select>
              <small class="bug-report-error" aria-live="polite"></small>
            </div>
            <div class="bug-report-field">
              <label for="bugReportPriority">Prioridade</label>
              <select id="bugReportPriority" name="prioridade" required data-fs-field>
                <option value="Baixa">Baixa</option>
                <option value="M&eacute;dia">M&eacute;dia</option>
                <option value="Alta">Alta</option>
              </select>
              <small class="bug-report-error" aria-live="polite"></small>
            </div>
          </div>
          <div class="bug-report-field">
            <label for="bugReportDescription">Descri&ccedil;&atilde;o</label>
            <textarea id="bugReportDescription" name="descricao" required placeholder="Descreva o que aconteceu ou qual melhoria voc&ecirc; sugere." data-fs-field></textarea>
            <small class="bug-report-error" aria-live="polite"></small>
          </div>
          <div class="bug-report-status" id="bugReportStatus" aria-live="polite" hidden></div>
          <div class="bug-report-actions">
            <button class="bug-report-cancel" type="button" data-bug-close>Cancelar</button>
            <button class="bug-report-submit" type="submit" data-fs-submit-btn>
              <i class="fa-regular fa-paper-plane" aria-hidden="true"></i>
              <span>Enviar relat&oacute;rio</span>
            </button>
          </div>
        </form>
      </section>
    `;

    document.body.append(button, overlay);
    bindBugReportEvents(button, overlay);
  }

  function bindBugReportEvents(button, overlay) {
    const form = overlay.querySelector("#bugReportForm");

    button.addEventListener("click", () => openBugReport(overlay));

    overlay.querySelectorAll("[data-bug-close]").forEach((item) => {
      item.addEventListener("click", () => closeBugReport(overlay));
    });

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) closeBugReport(overlay);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !overlay.hidden) closeBugReport(overlay);
    });

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      submitBugReport(form, overlay);
    });
  }

  function openBugReport(overlay) {
    lastFocusedElement = document.activeElement;
    const form = overlay.querySelector("#bugReportForm");
    const usuario = getCurrentUser();

    form.reset();
    clearErrors(form);
    clearStatus(overlay);
    setSubmitting(form, false);

    form.nome.value = usuario?.nome || usuario?.name || "";
    form.email.value = usuario?.email || "";
    form.pagina.value = window.location.href;
    form.prioridade.value = "Baixa";

    overlay.hidden = false;
    form.tipo?.focus();
  }

  function closeBugReport(overlay) {
    if (overlay.dataset.submitting === "true") return;

    overlay.hidden = true;
    clearErrors(overlay);
    clearStatus(overlay);
    lastFocusedElement?.focus?.();
  }

  function getCurrentUser() {
    const stored = localStorage.getItem("usuario") || localStorage.getItem("user");
    if (!stored) return null;

    try {
      return JSON.parse(stored);
    } catch (error) {
      return null;
    }
  }

  function normalizeProfile(perfil) {
    const profiles = {
      admin: "Administrador",
      administrador: "Administrador",
      usuario: "Usu\u00e1rio",
      proprietario: "Propriet\u00e1rio",
      locatario: "Locat\u00e1rio",
    };

    return profiles[String(perfil || "").toLowerCase()] || "N\u00e3o logado";
  }

  function getBrowserName() {
    const userAgent = navigator.userAgent;
    if (/Edg\//.test(userAgent)) return "Microsoft Edge";
    if (/OPR\//.test(userAgent)) return "Opera";
    if (/Chrome\//.test(userAgent)) return "Google Chrome";
    if (/Safari\//.test(userAgent) && !/Chrome\//.test(userAgent)) return "Safari";
    if (/Firefox\//.test(userAgent)) return "Firefox";
    return "N\u00e3o identificado";
  }

  function getOperatingSystem() {
    const userAgent = navigator.userAgent;
    const platform = navigator.platform || "";

    if (/Windows/i.test(userAgent) || /Win/i.test(platform)) return "Windows";
    if (/Android/i.test(userAgent)) return "Android";
    if (/iPhone|iPad|iPod/i.test(userAgent)) return "iOS";
    if (/Mac/i.test(platform)) return "macOS";
    if (/Linux/i.test(userAgent) || /Linux/i.test(platform)) return "Linux";
    return "N\u00e3o identificado";
  }

  function setFieldError(element, message) {
    const field = element.closest(".bug-report-field");
    const error = field?.querySelector(".bug-report-error");

    field?.classList.toggle("has-error", Boolean(message));
    if (error) error.textContent = message;
  }

  function clearErrors(scope) {
    scope.querySelectorAll(".bug-report-field").forEach((field) => {
      field.classList.remove("has-error");
      const error = field.querySelector(".bug-report-error");
      if (error) error.textContent = "";
    });
  }

  function setStatus(overlay, type, title, message) {
    const status = overlay.querySelector("#bugReportStatus");
    const strong = document.createElement("strong");
    const span = document.createElement("span");

    strong.textContent = title;
    span.textContent = message;
    status.hidden = false;
    status.className = `bug-report-status is-${type}`;
    status.replaceChildren(strong, span);
  }

  function clearStatus(overlay) {
    const status = overlay.querySelector("#bugReportStatus");
    status.hidden = true;
    status.className = "bug-report-status";
    status.textContent = "";
  }

  function setSubmitting(form, isSubmitting) {
    const submitButton = form.querySelector(".bug-report-submit");
    const submitText = submitButton.querySelector("span");
    const submitIcon = submitButton.querySelector("i");
    const overlay = form.closest(".bug-report-overlay");

    overlay.dataset.submitting = String(isSubmitting);
    submitButton.disabled = isSubmitting;
    submitButton.classList.toggle("is-loading", isSubmitting);
    submitText.textContent = isSubmitting ? "Enviando..." : "Enviar relat\u00f3rio";
    submitIcon.className = isSubmitting
      ? "fa-solid fa-circle-notch fa-spin"
      : "fa-regular fa-paper-plane";
  }

  function validateForm(form) {
    let firstInvalid = null;
    clearErrors(form);

    if (!form.tipo.value) {
      setFieldError(form.tipo, "Selecione o tipo do problema.");
      firstInvalid = firstInvalid || form.tipo;
    }

    if (!form.prioridade.value) {
      setFieldError(form.prioridade, "Selecione a prioridade.");
      firstInvalid = firstInvalid || form.prioridade;
    }

    if (form.email.value.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.value.trim())) {
      setFieldError(form.email, "Informe um e-mail v\u00e1lido.");
      firstInvalid = firstInvalid || form.email;
    }

    if (form.descricao.value.trim().length < 10) {
      setFieldError(form.descricao, "Descreva o problema com pelo menos 10 caracteres.");
      firstInvalid = firstInvalid || form.descricao;
    }

    if (firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }

  function buildPayload(form) {
    const usuario = getCurrentUser();
    const now = new Date();
    const url = window.location.href;
    const email = form.email.value.trim();
    const tipo = form.tipo.value;

    const payload = {
      _subject: `Porta Certa - ${tipo} reportado`,
      nome: form.nome.value.trim() || "N\u00e3o informado",
      email: email || "N\u00e3o informado",
      _replyto: email || undefined,
      perfil: normalizeProfile(usuario?.perfil || usuario?.tipo),
      pagina: document.title || "Porta Certa",
      "pagina onde ocorreu": document.title || "Porta Certa",
      "url completa": url,
      data: now.toLocaleDateString("pt-BR"),
      hora: now.toLocaleTimeString("pt-BR"),
      navegador: getBrowserName(),
      "sistema operacional": getOperatingSystem(),
      "resolucao da tela": `${window.screen.width}x${window.screen.height}`,
      "user agent": navigator.userAgent,
      "tipo do problema": tipo,
      prioridade: form.prioridade.value,
      descricao: form.descricao.value.trim(),
    };

    if (usuario?.id || usuario?.usuario_id || usuario?.id_usuario) {
      payload["id do usuario"] = usuario.id || usuario.usuario_id || usuario.id_usuario;
    }

    return payload;
  }

  async function submitBugReport(form, overlay) {
    clearStatus(overlay);

    if (!validateForm(form)) {
      setStatus(
        overlay,
        "error",
        "Revise o relat\u00f3rio",
        "Preencha os campos destacados antes de enviar."
      );
      return;
    }

    setSubmitting(form, true);

    try {
      const response = await fetch(FORMSPREE_ENDPOINT, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildPayload(form)),
      });

      if (!response.ok) {
        throw new Error(`Formspree respondeu com status ${response.status}`);
      }

      setStatus(
        overlay,
        "success",
        "Obrigado!",
        "Seu relat\u00f3rio foi enviado com sucesso. Nossa equipe ir\u00e1 analisar o problema."
      );
      form.reset();

      window.setTimeout(() => {
        setSubmitting(form, false);
        closeBugReport(overlay);
      }, AUTO_CLOSE_SUCCESS_DELAY);
    } catch (error) {
      setStatus(
        overlay,
        "error",
        "N\u00e3o foi poss\u00edvel enviar o relat\u00f3rio.",
        "Verifique sua conex\u00e3o e tente novamente."
      );
      setSubmitting(form, false);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureBugReport);
  } else {
    ensureBugReport();
  }
})();
