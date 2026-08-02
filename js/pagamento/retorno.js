const API_URL = window.PortaCertaConfig.API_URL;
const resolvePath = window.PortaCertaConfig.resolvePath;
const publicErrorMessage = window.PortaCertaConfig.getPublicErrorMessage;

function getToken() {
  return localStorage.getItem("token");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDateTime(value) {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function setState(kind, title, message, iconClass) {
  const icon = document.querySelector("[data-payment-icon]");
  const titleEl = document.querySelector("[data-payment-title]");
  const messageEl = document.querySelector("[data-payment-message]");

  if (icon) {
    icon.className = `payment-icon payment-icon--${kind}`;
    icon.innerHTML = `<i class="fa-solid ${iconClass}"></i>`;
  }

  if (titleEl) titleEl.textContent = title;
  if (messageEl) messageEl.textContent = publicErrorMessage(message);
}

function getDashboardUrl() {
  try {
    const usuario = JSON.parse(localStorage.getItem("usuario") || "null");
    const perfil = String(usuario?.perfil || "").toLowerCase();

    if (perfil === "admin") {
      return resolvePath("pages/dashboard-admin/index.html?page=financeiro");
    }
    if (perfil === "proprietario") {
      return resolvePath("pages/dashboard-proprietario/index.html?page=financeiro");
    }

    return resolvePath("pages/dashboard-locatario/index.html?page=financeiro");
  } catch (error) {
    return resolvePath("pages/dashboard-locatario/index.html?page=financeiro");
  }
}

function buildConfirmUrl() {
  const params = new URLSearchParams(window.location.search);
  const confirmParams = new URLSearchParams();
  const fields = [
    "pagamento_id",
    "external_reference",
    "payment_id",
    "collection_id",
    "preference_id",
  ];

  fields.forEach((field) => {
    const value = params.get(field);
    if (value) confirmParams.set(field, value);
  });

  return `${API_URL}/api/pagamentos/mercado-pago/confirmar?${confirmParams.toString()}`;
}

function renderDetails(pagamento) {
  const details = document.querySelector("[data-payment-details]");
  if (!details) return;

  details.hidden = false;
  details.innerHTML = `
    <div><dt>Imovel</dt><dd>${escapeHtml(pagamento.imovel || "-")}</dd></div>
    <div><dt>Contrato</dt><dd>${escapeHtml(pagamento.contrato_codigo || pagamento.contrato_id || "-")}</dd></div>
    <div><dt>Valor</dt><dd>${escapeHtml(formatCurrency(pagamento.valor))}</dd></div>
    <div><dt>Status</dt><dd>${escapeHtml(pagamento.status_traduzido || pagamento.status || "-")}</dd></div>
    <div><dt>Data</dt><dd>${escapeHtml(formatDateTime(pagamento.pago_em || pagamento.criado_em))}</dd></div>
  `;
}

function renderActions(pagamento = {}) {
  const actions = document.querySelector("[data-payment-actions]");
  if (!actions) return;

  const dashboardUrl = getDashboardUrl();
  const contratoUrl = pagamento.contrato_id
    ? resolvePath(
        `pages/dashboard-locatario/index.html?page=contratos&contrato_id=${encodeURIComponent(pagamento.contrato_id)}`,
      )
    : dashboardUrl;
  const retryUrl =
    pagamento.checkout_url || pagamento.sandbox_checkout_url || dashboardUrl;

  actions.innerHTML = `
    <a class="btn btn-primary" href="${escapeHtml(dashboardUrl)}">
      <i class="fa-solid fa-table-columns"></i> Ir para meu painel
    </a>
    ${
      pagamento.contrato_id
        ? `<a class="btn btn-secondary" href="${escapeHtml(contratoUrl)}"><i class="fa-solid fa-file-contract"></i> Ver contrato</a>`
        : ""
    }
    ${
      ["rejected", "cancelled", "canceled"].includes(String(pagamento.status || "").toLowerCase())
        ? `<a class="btn btn-secondary" href="${escapeHtml(retryUrl)}"><i class="fa-solid fa-rotate"></i> Tentar novamente</a>`
        : ""
    }
    ${
      ["pending", "in_process"].includes(String(pagamento.status || "").toLowerCase())
        ? `<button class="btn btn-secondary" type="button" data-refresh-status><i class="fa-solid fa-rotate"></i> Atualizar status</button>`
        : ""
    }
  `;

  actions.querySelector("[data-refresh-status]")?.addEventListener("click", consultarConfirmacao);
}

function aplicarResultado(payload) {
  const status = String(payload.status || "").toLowerCase();

  renderDetails(payload);
  renderActions(payload);

  if (status === "approved") {
    setState(
      "approved",
      "Pagamento aprovado!",
      "Seu pagamento foi confirmado com sucesso.",
      "fa-circle-check",
    );
    return;
  }

  if (status === "pending" || status === "in_process") {
    setState(
      "pending",
      "Seu pagamento esta pendente.",
      "Alguns meios de pagamento podem levar mais tempo para serem confirmados.",
      "fa-clock",
    );
    return;
  }

  setState(
    "error",
    "Nao foi possivel concluir o pagamento.",
    "O Mercado Pago nao confirmou este pagamento como aprovado.",
    "fa-circle-xmark",
  );
}

async function consultarConfirmacao() {
  const token = getToken();

  setState(
    "pending",
    "Estamos confirmando seu pagamento...",
    "Aguarde enquanto consultamos o sistema seguro de pagamentos.",
    "fa-spinner fa-spin",
  );

  if (!token) {
    setState(
      "pending",
      "Faca login para consultar o pagamento.",
      "A confirmacao depende de uma consulta autenticada ao sistema.",
      "fa-user-lock",
    );
    renderActions();
    return;
  }

  const response = await fetch(buildConfirmUrl(), {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const payload = await response.json().catch(() => null);

  if (
    window.PortaCertaConfig?.handlePrivacyConsentRequired?.(response, payload)
  ) {
    return;
  }

  if (!response.ok) {
    throw new Error(
      publicErrorMessage(payload, "Nao foi possivel confirmar o pagamento."),
    );
  }

  aplicarResultado(payload);
}

consultarConfirmacao().catch((error) => {
  setState(
    "error",
    "Nao foi possivel confirmar o pagamento.",
    publicErrorMessage(error, "Nao foi possivel confirmar o pagamento."),
    "fa-triangle-exclamation",
  );
  renderActions();
});
