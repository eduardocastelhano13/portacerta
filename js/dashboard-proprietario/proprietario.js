/* =========================================================================
   PORTA CERTA - Painel do Proprietário
   Integração com API real do proprietário.
   ========================================================================= */

/* =========================================================================
   1. ESTADO
   ========================================================================= */
const API_URL = window.PortaCertaConfig.API_URL;
const resolvePath = window.PortaCertaConfig.resolvePath;
const publicErrorMessage = window.PortaCertaConfig.getPublicErrorMessage;
const API_ORIGIN = new URL(API_URL).origin;

const state = {
  imoveis: [],
  visitas: [],
  contratos: [],
  financeiro: null,
  recebimentos: [],
  perfil: null,
  configuracoes: null,
  dashboardResumo: null,
  imagensPorImovel: {}, // { [imovelId]: [ { id, url, principal }, ... ] }
  imovelSelecionadoImagens: null,
};

const loadingOverlay = document.getElementById("loadingOverlay");
const modalOverlay = document.getElementById("modalOverlay");
const modalBox = document.getElementById("modalBox");

const toastIcons = {
  success: "fa-circle-check",
  error: "fa-circle-xmark",
  info: "fa-circle-info",
  warning: "fa-triangle-exclamation",
};

/* =========================================================================
   2. UTILITÁRIOS (formatação, toast, escape)
   ========================================================================= */
function showLoadingState() {
  loadingOverlay?.classList.add("show");
}
function hideLoadingState() {
  loadingOverlay?.classList.remove("show");
}

function showToast(type, title, message) {
  const stack = document.getElementById("toastStack");
  if (!stack) return;
  const safeMessage = publicErrorMessage(message);
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <i class="fa-solid ${toastIcons[type] || toastIcons.info} t-icon"></i>
    <div>
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(safeMessage)}</p>
    </div>
    <i class="fa-solid fa-xmark close-t"></i>
  `;
  stack.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("show"));

  const remove = () => {
    toast.classList.remove("show");
    window.setTimeout(() => toast.remove(), 300);
  };
  toast.querySelector(".close-t").addEventListener("click", remove);
  window.setTimeout(remove, 5000);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeUploadUrl(value) {
  const rawUrl = String(value || "").trim().replace(/\\/g, "/");

  if (!rawUrl) return null;
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  if (rawUrl.startsWith("/uploads/")) return `${API_ORIGIN}${rawUrl}`;
  if (rawUrl.startsWith("uploads/")) return `${API_ORIGIN}/${rawUrl}`;
  if (rawUrl.startsWith("/")) return rawUrl;

  return null;
}

function formatCurrency(value) {
  const number = Number(value ?? 0);
  return number.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDate(value) {
  if (!value) return "Nenhum dado disponível";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("pt-BR");
}

function formatDateTime(value) {
  if (!value) return "Nenhum dado disponível";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("pt-BR");
}

function formatNumber(value, fractionDigits = 0) {
  const number = Number(value ?? 0);
  return number.toLocaleString("pt-BR", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

function normalizeFilterText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function getActiveChipLabel(containerId) {
  return normalizeFilterText(
    document.getElementById(containerId)?.querySelector(".chip.active")
      ?.textContent || "",
  );
}

function setActiveChip(button) {
  const group = button.closest(".filter-chips");
  group?.querySelectorAll(".chip").forEach((chip) => chip.classList.remove("active"));
  button.classList.add("active");
}

function imovelPassaStatus(imovel, label) {
  const status = normalizeFilterText(imovel.status);

  if (!label || label === "todos") return true;
  if (label === "em negociacao") return status.includes("negociacao");

  return status === label;
}

function ordenarImoveis(list, label) {
  const rows = [...list];

  if (label.includes("preco")) {
    return rows.sort((a, b) => Number(a.valor || 0) - Number(b.valor || 0));
  }

  if (label.includes("visualizacoes")) {
    return rows.sort(
      (a, b) => Number(b.visualizacoes || 0) - Number(a.visualizacoes || 0),
    );
  }

  return rows.sort((a, b) => {
    const dataA = new Date(a.criado_em || 0).getTime();
    const dataB = new Date(b.criado_em || 0).getTime();
    return dataB - dataA;
  });
}

/* =========================================================================
   3. SESSAO E API
   ========================================================================= */
function getToken() {
  return localStorage.getItem("token");
}

function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem("usuario") || "null");
  } catch (error) {
    return null;
  }
}

function atualizarUsuarioLocal(perfil) {
  const usuarioAtual = getStoredUser() || {};
  const usuarioAtualizado = { ...usuarioAtual, ...(perfil || {}) };

  localStorage.setItem("usuario", JSON.stringify(usuarioAtualizado));

  return usuarioAtualizado;
}

function getNormalizedPerfil() {
  return String(getStoredUser()?.perfil || "")
    .trim()
    .toLowerCase();
}

function getRedirectPathByPerfil(perfil) {
  const normalizedPerfil = String(perfil || "")
    .trim()
    .toLowerCase();

  if (normalizedPerfil === "admin") {
    return "../dashboard-admin/index.html";
  }

  if (normalizedPerfil === "proprietario") {
    return "../dashboard-proprietario/index.html";
  }

  if (normalizedPerfil === "locatario") {
    return "../dashboard-locatario/index.html";
  }

  return "../dashboard-locatario/index.html";
}

function redirectToAllowedArea() {
  window.location.href = getRedirectPathByPerfil(getNormalizedPerfil());
}

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.href = "../login/index.html";
}

function ensureAuthenticated() {
  if (!getToken()) {
    window.location.href = "../login/index.html";
    return false;
  }

  if (getNormalizedPerfil() !== "proprietario") {
    redirectToAllowedArea();
    return false;
  }

  return true;
}

async function apiRequest(endpoint, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };

  if (!options.isForm) {
    headers["Content-Type"] = "application/json";
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}/api${endpoint}`, {
    ...options,
    headers,
  });

  let payload = null;

  try {
    payload = await response.json();
  } catch (error) {
    payload = null;
  }

  if (response.status === 401) {
    showToast(
      "error",
      "Sessão expirada",
      "Faça login novamente para continuar.",
    );
    logout();
    throw new Error("Não autorizado.");
  }

  if (
    window.PortaCertaConfig?.handlePrivacyConsentRequired?.(response, payload)
  ) {
    return new Promise(() => {});
  }

  if (!response.ok) {
    const message = publicErrorMessage(
      payload,
      "Nao foi possivel concluir sua solicitacao.",
    );
    const error = new Error(message);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}

function extractRecords(response, key) {
  if (Array.isArray(response)) return response;
  if (!response || typeof response !== "object") return [];
  if (Array.isArray(response[key])) return response[key];
  if (Array.isArray(response.dados)) return response.dados;
  if (Array.isArray(response.data)) return response.data;
  return [];
}

function setButtonLoading(button, isLoading, loadingLabel = "Salvando...") {
  if (!button) return;

  if (isLoading) {
    button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i><span>${escapeHtml(loadingLabel)}</span>`;
    return;
  }

  button.disabled = false;
  if (button.dataset.originalHtml) {
    button.innerHTML = button.dataset.originalHtml;
    delete button.dataset.originalHtml;
  }
}

/* =========================================================================
   4. CARREGAMENTO DE DADOS
   ========================================================================= */
async function loadImoveis() {
  const response = await apiRequest("/imoveis/meus");
  state.imoveis = extractRecords(response, "imoveis");
  await loadImoveisImages();
}

async function loadVisitas() {
  const response = await apiRequest("/visitas/proprietario");
  state.visitas = extractRecords(response, "visitas");
}

async function loadContratos() {
  const response = await apiRequest("/contratos/meus");
  state.contratos = extractRecords(response, "contratos");
}

async function loadFinanceiro() {
  const [resumoResponse, recebimentosResponse] = await Promise.all([
    apiRequest("/proprietarios/financeiro/resumo"),
    apiRequest("/proprietarios/financeiro/recebimentos"),
  ]);

  state.financeiro = resumoResponse?.resumo || resumoResponse || {};
  state.recebimentos = extractRecords(recebimentosResponse, "recebimentos");
}

async function loadPerfil() {
  state.perfil = await apiRequest("/usuarios/me");
  atualizarUsuarioLocal(state.perfil);
  return state.perfil;
}

async function loadConfiguracoes() {
  state.configuracoes = await apiRequest("/usuarios/configuracoes");
  renderConfiguracoesPrivacidade();
  return state.configuracoes;
}

async function loadDashboard() {
  const response = await apiRequest("/admin/dashboard/proprietario");
  const dashboard = response?.dashboard || response || {};

  state.dashboardResumo = {
    meusImoveis: dashboard.totalImoveis ?? state.imoveis.length,
    visitasAgendadas: state.visitas.length,
    contratosAtivos: state.contratos.length,
    avaliacaoMedia: dashboard.avaliacaoMedia ?? null,
    totalAvaliacoes: dashboard.totalAvaliacoes ?? 0,
  };
}

function normalizarImagem(imovelId, imagem) {
  return {
    ...imagem,
    id: imagem.id,
    url: normalizeUploadUrl(
      imagem.url ||
        imagem.arquivo_url ||
        `/uploads/imoveis/${imovelId}/${imagem.arquivo}`,
    ),
    principal: Boolean(imagem.principal),
  };
}

async function carregarImagensDoImovel(imovelId) {
  const response = await apiRequest(`/imoveis/${imovelId}/imagens`);
  const imagens = extractRecords(response, "imagens").map((imagem) =>
    normalizarImagem(imovelId, imagem),
  );

  state.imagensPorImovel[imovelId] = imagens;

  const imovel = state.imoveis.find(
    (item) => String(item.id) === String(imovelId),
  );
  const principal = imagens.find((imagem) => imagem.principal) || imagens[0];

  if (imovel) {
    imovel.imagens = imagens;
    imovel.imagem_principal_url = principal?.url || null;
  }

  return imagens;
}

async function loadImoveisImages() {
  await Promise.all(
    state.imoveis.map(async (imovel) => {
      try {
        await carregarImagensDoImovel(imovel.id);
      } catch (error) {
        state.imagensPorImovel[imovel.id] = [];
        imovel.imagens = [];
        imovel.imagem_principal_url = null;
      }
    }),
  );
}

/* =========================================================================
   5. RENDERIZAÇÃO - HELPERS GENÉRICOS
   ========================================================================= */
function renderTextTable(target, columns, rows, emptyMessage) {
  if (!target) return;
  const head = columns.map((c) => `<th>${escapeHtml(c.label)}</th>`).join("");

  if (!rows.length) {
    target.innerHTML = `
      <thead><tr>${head}</tr></thead>
      <tbody><tr><td colspan="${columns.length}" style="text-align:center;">${escapeHtml(emptyMessage)}</td></tr></tbody>
    `;
    return;
  }

  const body = rows
    .map(
      (row) =>
        `<tr>${columns.map((c) => `<td>${c.render(row)}</td>`).join("")}</tr>`,
    )
    .join("");
  target.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
}

function renderMiniList(target, items, renderer, emptyMessage) {
  if (!target) return;
  if (!items.length) {
    target.innerHTML = `
      <div class="mini-item">
        <div class="info"><strong>${escapeHtml(emptyMessage)}</strong><span>Nenhum dado disponível</span></div>
      </div>
    `;
    return;
  }
  target.innerHTML = items.map(renderer).join("");
}

function statusBadge(label, cls = "badge-gray") {
  return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
}

function getImovelStatusBadge(status) {
  const normalized = String(status || "").toLowerCase();
  const meta = {
    "disponível": ["Disponível", "badge-green"],
    disponivel: ["Disponível", "badge-green"],
    alugado: ["Alugado", "badge-red"],
    vendido: ["Vendido", "badge-navy"],
    "negociação": ["Negociação", "badge-amber"],
    negociacao: ["Negociação", "badge-amber"],
  };
  const [label, cls] = meta[normalized] || [
    status || "Sem status",
    "badge-gray",
  ];
  return statusBadge(label, cls);
}

function getVisitaStatusBadge(status) {
  const normalized = String(status || "").toLowerCase();
  const meta = {
    pendente: ["Pendente", "badge-amber"],
    aceita: ["Aceita", "badge-green"],
    aprovada: ["Aprovada", "badge-green"],
    recusada: ["Recusada", "badge-red"],
    cancelada: ["Cancelada", "badge-red"],
    realizada: ["Concluída", "badge-navy"],
    concluida: ["Concluída", "badge-navy"],
    visita_liberada: ["Liberada", "badge-green"],
    aguardando_pagamento: ["Aguardando pagamento", "badge-amber"],
  };
  const [label, cls] = meta[normalized] || [
    status || "Sem status",
    "badge-gray",
  ];
  return statusBadge(label, cls);
}

function getContratoStatusBadge(status) {
  const normalized = String(status || "").toLowerCase();
  const meta = {
    ativo: ["Ativo", "badge-green"],
    finalizado: ["Encerrado", "badge-gray"],
    encerrado: ["Encerrado", "badge-gray"],
    cancelado: ["Cancelado", "badge-red"],
  };
  const [label, cls] = meta[normalized] || [
    status || "Sem status",
    "badge-gray",
  ];
  return statusBadge(label, cls);
}

function getPagamentoStatusBadge(status) {
  const normalized = String(status || "").toLowerCase();
  const meta = {
    approved: ["Pago", "badge-green"],
    pending: ["Pendente", "badge-amber"],
    in_process: ["Em análise", "badge-blue"],
    overdue: ["Atrasado", "badge-red"],
    rejected: ["Rejeitado", "badge-red"],
    cancelled: ["Cancelado", "badge-gray"],
    refunded: ["Reembolsado", "badge-blue"],
    charged_back: ["Contestação", "badge-red"],
  };
  const [label, cls] = meta[normalized] || [
    status || "Sem status",
    "badge-gray",
  ];
  return statusBadge(label, cls);
}

function renderFinanceKpi(icon, label, value, tone = "gold") {
  const tones = {
    gold: ["var(--gold-100)", "var(--gold-700)"],
    green: ["var(--success-bg)", "var(--success)"],
    red: ["var(--danger-bg)", "var(--danger)"],
    blue: ["var(--info-bg)", "var(--info)"],
    navy: ["#e7ecfb", "var(--navy-800)"],
    gray: ["var(--neutral-bg)", "var(--ink-600)"],
  };
  const [background, color] = tones[tone] || tones.gold;

  return `
    <div class="kpi-card">
      <div class="kpi-top">
        <div class="kpi-icon" style="background:${background};color:${color};">
          <i class="fa-solid ${icon}"></i>
        </div>
      </div>
      <div class="kpi-value">${escapeHtml(value)}</div>
      <div class="kpi-label">${escapeHtml(label)}</div>
    </div>
  `;
}

function renderFinanceBars(targetId, rows, labelGetter, valueGetter, emptyMessage) {
  const target = document.getElementById(targetId);
  if (!target) return;

  const safeRows = Array.isArray(rows) ? rows : [];
  if (!safeRows.length) {
    target.innerHTML = `<p class="finance-note">${escapeHtml(emptyMessage)}</p>`;
    return;
  }

  const maxValue = Math.max(
    ...safeRows.map((row) => Math.abs(Number(valueGetter(row) || 0))),
    1,
  );

  target.innerHTML = safeRows
    .map((row) => {
      const value = Number(valueGetter(row) || 0);
      const percent = Math.max(4, Math.round((Math.abs(value) / maxValue) * 100));

      return `
        <div class="finance-bar">
          <div class="finance-bar__head">
            <span>${escapeHtml(labelGetter(row))}</span>
            <strong>${escapeHtml(formatCurrency(value))}</strong>
          </div>
          <div class="finance-bar__track">
            <span class="finance-bar__fill" style="--bar-value:${percent}%;"></span>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderConfiguracoesPrivacidade() {
  document
    .getElementById("privacyMarketingSwitch")
    ?.classList.toggle("on", Boolean(state.configuracoes?.marketing));
}

function collectConfiguracoesPrivacidade() {
  const notifSwitches =
    document.getElementById("conf-notif")?.querySelectorAll("[data-switch]") || [];
  const securitySwitches =
    document.getElementById("conf-seguranca")?.querySelectorAll("[data-switch]") || [];

  return {
    notificacoes: Boolean(
      notifSwitches[0]?.classList.contains("on") ||
        notifSwitches[1]?.classList.contains("on") ||
        notifSwitches[3]?.classList.contains("on"),
    ),
    whatsapp: Boolean(notifSwitches[2]?.classList.contains("on")),
    email: Boolean(
      notifSwitches[0]?.classList.contains("on") ||
        notifSwitches[1]?.classList.contains("on") ||
        notifSwitches[3]?.classList.contains("on") ||
        securitySwitches[1]?.classList.contains("on"),
    ),
    autenticacao_duas_etapas: Boolean(securitySwitches[0]?.classList.contains("on")),
    marketing: Boolean(
      document.getElementById("privacyMarketingSwitch")?.classList.contains("on"),
    ),
  };
}

async function salvarConfiguracoesPrivacidade(button = null) {
  setButtonLoading(button, true, "Salvando...");

  try {
    const payload = collectConfiguracoesPrivacidade();

    await apiRequest("/usuarios/configuracoes", {
      method: "PUT",
      body: JSON.stringify(payload),
    });

    state.configuracoes = payload;
    showToast("success", "Preferências salvas", "Suas preferências foram atualizadas.");
  } finally {
    setButtonLoading(button, false);
  }
}

async function baixarMeusDados(button = null) {
  setButtonLoading(button, true, "Gerando...");

  try {
    const response = await fetch(`${API_URL}/api/privacidade/exportar`, {
      headers: {
        Authorization: `Bearer ${getToken()}`,
      },
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      if (
        window.PortaCertaConfig?.handlePrivacyConsentRequired?.(
          response,
          payload,
        )
      ) {
        return;
      }
      throw new Error(payload?.mensagem || "Não foi possível exportar seus dados.");
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `porta-certa-meus-dados-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    showToast("success", "Dados exportados", "O arquivo JSON foi gerado com sucesso.");
  } finally {
    setButtonLoading(button, false);
  }
}

function abrirConfirmacaoExclusaoConta() {
  openModal(
    "Excluir conta",
    `
      <p class="privacy-confirm-copy">
        Os dados pessoais serão removidos ou anonimizados. Contratos obrigatórios por lei poderão permanecer armazenados.
        Para confirmar, informe sua senha atual e digite EXCLUIR.
      </p>
      <form id="formExcluirConta">
        <div class="field">
          <label>Senha atual</label>
          <input name="senha_atual" type="password" required autocomplete="current-password" />
        </div>
        <div class="field">
          <label>Confirmação</label>
          <input name="confirmacao" type="text" placeholder="EXCLUIR" required />
        </div>
        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary" style="background: var(--danger);">
            <i class="fa-solid fa-trash"></i> Excluir conta
          </button>
        </div>
      </form>
    `,
  );

  modalBox.querySelector("[data-close-modal]")?.addEventListener("click", closeModal);
  modalBox.querySelector("#formExcluirConta")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.target);
    const submitButton = event.target.querySelector('button[type="submit"]');

    setButtonLoading(submitButton, true, "Excluindo...");

    try {
      await apiRequest("/privacidade/minha-conta", {
        method: "DELETE",
        body: JSON.stringify({
          senha_atual: form.get("senha_atual"),
          confirmacao: form.get("confirmacao"),
        }),
      });

      localStorage.removeItem("token");
      localStorage.removeItem("usuario");
      window.location.href = resolvePath("pages/login/index.html");
    } catch (error) {
      showToast("error", "Excluir conta", error.message);
      setButtonLoading(submitButton, false);
    }
  });
}

/* =========================================================================
   6. MODAL GENÉRICO
   ========================================================================= */
function openModal(title, bodyHtml, footerHtml = "") {
  modalBox.innerHTML = `
    <div class="modal-head">
      <h3>${escapeHtml(title)}</h3>
      <button class="modal-close" data-close-modal><i class="fa-solid fa-xmark"></i></button>
    </div>
    <div class="modal-body">${bodyHtml}</div>
    ${footerHtml ?`<div class="modal-foot">${footerHtml}</div>` : ""}
  `;
  modalOverlay.classList.add("open");
  modalBox
    .querySelectorAll("[data-close-modal]")
    .forEach((button) => button.addEventListener("click", closeModal));
}

function closeModal() {
  modalOverlay.classList.remove("open");
}

modalOverlay?.addEventListener("click", (event) => {
  if (event.target === modalOverlay) closeModal();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeModal();
});

function buildDetailGrid(items) {
  return `
    <div class="detail-grid">
      ${items
        .map(
          (item) => `
            <div class="detail-item"><span>${escapeHtml(item.label)}</span><strong>${item.value}</strong></div>
          `,
        )
        .join("")}
    </div>
  `;
}

function bindModalForm(submitHandler) {
  const form = modalBox.querySelector("form");
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = form.querySelector('button[type="submit"]');
    setButtonLoading(submitButton, true, "Processando...");
    try {
      await submitHandler(new FormData(form));
    } catch (error) {
      showToast("error", "Operacao nao concluida", error.message);
    } finally {
      setButtonLoading(submitButton, false);
    }
  });
}

/* =========================================================================
   7. DASHBOARD
   ========================================================================= */
function renderDashboard() {
  const resumo = state.dashboardResumo || {};
  const setKpi = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };

  setKpi("kpiMeusImoveis", formatNumber(resumo.meusImoveis ?? 0));
  setKpi("kpiVisitasAgendadas", formatNumber(resumo.visitasAgendadas ?? 0));
  setKpi("kpiContratosAtivos", formatNumber(resumo.contratosAtivos ?? 0));
  const avaliacaoMedia =
    resumo.avaliacaoMedia !== null && resumo.avaliacaoMedia !== undefined
      ?Number(resumo.avaliacaoMedia).toLocaleString("pt-BR", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        })
      : "Sem avaliações";
  setKpi("kpiAvaliacaoMedia", avaliacaoMedia);

  renderImovelRow(
    document.getElementById("tableImoveisDash"),
    state.imoveis.slice(0, 6),
  );

  renderMiniList(
    document.getElementById("listVisitasDash"),
    state.visitas.slice(0, 5),
    (visita) => `
      <div class="mini-item">
        <div class="info">
          <strong>${escapeHtml(visita.imovel || `Imóvel #${visita.id_imovel || "-"}`)}</strong>
          <span>${escapeHtml(formatDate(visita.data_visita))} - ${escapeHtml(visita.horario || "-")}</span>
        </div>
        ${getVisitaStatusBadge(visita.status)}
      </div>
    `,
    "Nenhuma visita agendada.",
  );

  renderMiniList(
    document.getElementById("listContratosDash"),
    state.contratos.slice(0, 5),
    (contrato) => `
      <div class="mini-item">
        <div class="info">
          <strong>${escapeHtml(contrato.codigo || `Contrato #${contrato.id}`)}</strong>
          <span>${escapeHtml(contrato.imovel || "-")}</span>
        </div>
        ${getContratoStatusBadge(contrato.status)}
      </div>
    `,
    "Nenhum contrato encontrado.",
  );
}

/* =========================================================================
   8. IMÓVEIS (Meus imóveis / Cadastrar imóvel)
   ========================================================================= */
function renderImovelRow(table, rows) {
  renderTextTable(
    table,
    [
      {
        label: "Imóvel",
        render: (item) => `
          <div class="cell-media">
            ${
              item.imagem_principal_url
                ?`<img src="${escapeHtml(item.imagem_principal_url)}" alt="${escapeHtml(item.titulo)}">`
                : `<div class="cell-avatar" style="display:flex;align-items:center;justify-content:center;background:var(--neutral-bg);"><i class="fa-solid fa-image"></i></div>`
            }
            <div class="cell-title">
              <strong>${escapeHtml(item.titulo)}</strong>
              <span>#${item.id} - ${escapeHtml(item.tipo || "-")}</span>
            </div>
          </div>
        `,
      },
      { label: "Bairro", render: (item) => escapeHtml(item.bairro || "-") },
      { label: "Valor", render: (item) => formatCurrency(item.valor) },
      { label: "Status", render: (item) => getImovelStatusBadge(item.status) },
      {
        label: "Ações",
        render: (item) => `
          <div class="row-actions">
            <button class="view" data-imovel-view="${item.id}"><i class="fa-solid fa-eye"></i></button>
            <button class="edit" data-imovel-edit="${item.id}"><i class="fa-solid fa-pen"></i></button>
            <button class="del" data-imovel-delete="${item.id}"><i class="fa-solid fa-trash"></i></button>
          </div>
        `,
      },
    ],
    rows,
    "Nenhum dado disponível.",
  );
  bindImovelRowActions(table);
}

function renderImoveis(list = state.imoveis) {
  const table = document.getElementById("tableMeusImoveis");
  if (!table) return;

  renderTextTable(
    table,
    [
      {
        label: "Foto",
        render: (item) =>
          item.imagem_principal_url
            ?`<img src="${escapeHtml(item.imagem_principal_url)}" alt="${escapeHtml(item.titulo)}" style="width:46px;height:46px;border-radius:10px;object-fit:cover;">`
            : `<div class="cell-avatar" style="display:flex;align-items:center;justify-content:center;background:var(--neutral-bg);"><i class="fa-solid fa-image"></i></div>`,
      },
      {
        label: "Título",
        render: (item) =>
          `<div class="cell-title"><strong>${escapeHtml(item.titulo)}</strong><span>#${item.id}</span></div>`,
      },
      { label: "Tipo", render: (item) => escapeHtml(item.tipo || "-") },
      { label: "Bairro", render: (item) => escapeHtml(item.bairro || "-") },
      { label: "Valor", render: (item) => formatCurrency(item.valor) },
      { label: "Status", render: (item) => getImovelStatusBadge(item.status) },
      {
        label: "Data cadastro",
        render: (item) => escapeHtml(formatDate(item.criado_em)),
      },
      {
        label: "Visualizações",
        render: (item) => formatNumber(item.visualizacoes ?? 0),
      },
      {
        label: "Ações",
        render: (item) => `
          <div class="row-actions">
            <button class="view" data-imovel-view="${item.id}"><i class="fa-solid fa-eye"></i></button>
            <button class="edit" data-imovel-edit="${item.id}"><i class="fa-solid fa-pen"></i></button>
            <button class="edit" data-imovel-imagens="${item.id}"><i class="fa-solid fa-images"></i></button>
            <button class="del" data-imovel-delete="${item.id}"><i class="fa-solid fa-trash"></i></button>
          </div>
        `,
      },
    ],
    list,
    "Nenhum dado disponível.",
  );

  const resumoEl = document.getElementById("meusImoveisResumo");
  if (resumoEl) {
    resumoEl.textContent = `Mostrando ${list.length} de ${state.imoveis.length} imóveis`;
  }

  bindImovelRowActions(table);
  table.querySelectorAll("[data-imovel-imagens]").forEach((button) => {
    button.addEventListener("click", () => {
      goToPage("gerenciar-imagens");
      const select = document.getElementById("gerenciarImagensSelect");
      if (select) {
        select.value = button.dataset.imovelImagens;
        select.dispatchEvent(new Event("change"));
      }
    });
  });
}

function bindImovelRowActions(table) {
  if (!table) return;
  table.querySelectorAll("[data-imovel-view]").forEach((button) => {
    button.addEventListener("click", () =>
      openImovelDetails(button.dataset.imovelView),
    );
  });
  table.querySelectorAll("[data-imovel-edit]").forEach((button) => {
    button.addEventListener("click", () =>
      openImovelForEdit(button.dataset.imovelEdit),
    );
  });
  table.querySelectorAll("[data-imovel-delete]").forEach((button) => {
    button.addEventListener("click", () =>
      confirmDeleteImovel(button.dataset.imovelDelete),
    );
  });
}

function openImovelDetails(id) {
  const imovel = state.imoveis.find((item) => String(item.id) === String(id));
  if (!imovel) {
    showToast("error", "Imóvel", "Não foi possível localizar este imóvel.");
    return;
  }
  const imagens = state.imagensPorImovel[imovel.id] || [];
  const principal = imagens.find((img) => img.principal) || imagens[0];

  openModal(
    imovel.titulo || `Imóvel #${id}`,
    `
      ${principal ?`<img class="modal-property-img" src="${principal.url}" alt="${escapeHtml(imovel.titulo || "Imóvel")}">` : ""}
      ${buildDetailGrid([
        { label: "ID", value: escapeHtml(imovel.id) },
        { label: "Tipo", value: escapeHtml(imovel.tipo || "-") },
        { label: "Finalidade", value: escapeHtml(imovel.finalidade || "-") },
        { label: "Valor", value: escapeHtml(formatCurrency(imovel.valor)) },
        { label: "Área", value: escapeHtml(imovel.area || "-") },
        { label: "Quartos", value: escapeHtml(imovel.quartos || "-") },
        { label: "Status", value: escapeHtml(imovel.status || "-") },
        {
          label: "Endereço",
          value: escapeHtml(
            [
              imovel.endereco,
              imovel.numero,
              imovel.bairro,
              imovel.cidade,
              imovel.estado,
            ]
              .filter(Boolean)
              .join(", "),
          ),
        },
      ])}
    `,
    `<button class="btn btn-outline" data-close-modal>Fechar</button>
     <button class="btn btn-primary" id="modalEditarImovel">Editar imóvel</button>`,
  );
  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  modalBox
    .querySelector("#modalEditarImovel")
    ?.addEventListener("click", () => {
      closeModal();
      openImovelForEdit(id);
    });
}

const CARACTERISTICAS_IMOVEL = [
  "mobiliado",
  "aceita_pet",
  "piscina",
  "academia",
  "portaria_24h",
  "elevador",
  "varanda",
  "area_servico",
];

async function findMeuImovel(id) {
  let imovel = state.imoveis.find((item) => String(item.id) === String(id));

  if (!imovel) {
    await loadImoveis();
    imovel = state.imoveis.find((item) => String(item.id) === String(id));
  }

  return imovel;
}

async function openImovelForEdit(id) {
  const imovel = await findMeuImovel(id);
  if (!imovel) {
    showToast("error", "Imóvel", "Não foi possível localizar este imóvel.");
    return;
  }
  fillImovelForm(imovel);
  goToPage("cadastrar-imovel");
}

function fillImovelForm(imovel) {
  const form = document.getElementById("formCadastroImovel");
  if (!form) return;

  const tituloForm = document.getElementById("cadastrarImovelTitulo");
  const textoBotao = document.getElementById("btnSalvarImovelTexto");
  const imovelIdInput = document.getElementById("imovelId");

  if (tituloForm) {
    tituloForm.textContent = imovel ?"Editar imóvel" : "Cadastrar imóvel";
  }

  if (textoBotao) {
    textoBotao.textContent = imovel ?"Salvar alterações" : "Cadastrar imóvel";
  }

  if (imovelIdInput) {
    imovelIdInput.value = imovel?.id || "";
  }

  const map = {
    imovelTitulo: "titulo",
    imovelTipo: "tipo",
    imovelDescricao: "descricao",
    imovelFinalidade: "finalidade",
    imovelValor: "valor",
    imovelCondominio: "condominio",
    imovelIptu: "iptu",
    imovelArea: "area",
    imovelQuartos: "quartos",
    imovelBanheiros: "banheiros",
    imovelSuites: "suites",
    imovelGaragens: "vagas",
    imovelCep: "cep",
    imovelEndereco: "endereco",
    imovelNumero: "numero",
    imovelComplemento: "complemento",
    imovelBairro: "bairro",
    imovelCidade: "cidade",
    imovelEstado: "estado",
    imovelLatitude: "latitude",
    imovelLongitude: "longitude",
  };
  Object.entries(map).forEach(([fieldId, prop]) => {
    const el = document.getElementById(fieldId);
    if (el) el.value = imovel?.[prop] ?? "";
  });

  document
    .querySelectorAll("#imovelCaracteristicas input[type=checkbox]")
    .forEach((input) => {
      input.checked = Boolean(imovel?.[input.value]);
      input.closest(".tag-toggle")?.classList.toggle("on", input.checked);
    });

  const preview = document.getElementById("imovelImagensPreview");
  const imagensInput = document.getElementById("imovelImagensInput");

  if (preview) preview.innerHTML = "";
  if (imagensInput) imagensInput.value = "";
}

function resetImovelForm() {
  document.getElementById("formCadastroImovel")?.reset();
  fillImovelForm(null);
}

function coletarPayloadImovel() {
  const payload = {
    titulo: document.getElementById("imovelTitulo").value.trim(),
    tipo: document.getElementById("imovelTipo").value,
    descricao: document.getElementById("imovelDescricao").value.trim(),
    finalidade: document.getElementById("imovelFinalidade").value,
    valor: Number(document.getElementById("imovelValor").value) || 0,
    condominio: Number(document.getElementById("imovelCondominio").value) || 0,
    iptu: Number(document.getElementById("imovelIptu").value) || 0,
    area: Number(document.getElementById("imovelArea").value) || 0,
    quartos: Number(document.getElementById("imovelQuartos").value) || 0,
    banheiros: Number(document.getElementById("imovelBanheiros").value) || 0,
    suites: Number(document.getElementById("imovelSuites").value) || 0,
    vagas: Number(document.getElementById("imovelGaragens").value) || 0,
    cep: document.getElementById("imovelCep").value.trim(),
    endereco: document.getElementById("imovelEndereco").value.trim(),
    numero: document.getElementById("imovelNumero").value.trim(),
    complemento: document.getElementById("imovelComplemento").value.trim(),
    bairro: document.getElementById("imovelBairro").value.trim(),
    cidade: document.getElementById("imovelCidade").value.trim(),
    estado: document.getElementById("imovelEstado").value.trim(),
    latitude: document.getElementById("imovelLatitude").value.trim(),
    longitude: document.getElementById("imovelLongitude").value.trim(),
  };

  CARACTERISTICAS_IMOVEL.forEach((key) => {
    payload[key] =
      document.querySelector(`#imovelCaracteristicas input[value="${key}"]`)
        ?.checked ?? false;
  });

  return payload;
}

/** Cria um novo imóvel - apenas em memória (sem API). */
async function saveImovel(payload) {
  return await apiRequest("/imoveis", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/** Atualiza um imóvel existente - apenas em memória (sem API). */
async function updateImovel(id, payload) {
  return await apiRequest(`/imoveis/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

/** Executa etapas secundarias apos o imovel ja ter sido salvo. */
async function executarPosCadastroImovel({ id, imovelId, arquivos }) {
  showToast(
    "success",
    id ?"Imóvel atualizado" : "Imóvel cadastrado",
    id ?"Imóvel atualizado com sucesso." : "Imóvel cadastrado com sucesso.",
  );

  if (imovelId && arquivos?.length) {
    try {
      await uploadImagem(imovelId, arquivos);
    } catch (error) {
      showToast(
        "warning",
        "Fotos não enviadas",
        `O imóvel foi salvo, mas não foi possível enviar as fotos. ${error.message}`,
      );
    }
  }

  resetImovelForm();
  await refreshAllData({ showErrors: false });
  goToPage("meus-imoveis");
}

async function deleteImovel(id) {
  await apiRequest(`/imoveis/${id}`, { method: "DELETE" });
  delete state.imagensPorImovel[id];
}

function confirmDeleteImovel(id) {
  openModal(
    "Excluir imóvel",
    "<p>Tem certeza de que deseja excluir este imóvel? Esta ação não pode ser desfeita.</p>",
    `
      <button class="btn btn-outline" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="confirmDeleteImovel" style="background: var(--danger);">Excluir</button>
    `,
  );
  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  modalBox
    .querySelector("#confirmDeleteImovel")
    ?.addEventListener("click", async (event) => {
      const button = event.currentTarget;
      setButtonLoading(button, true, "Excluindo...");
      try {
        await deleteImovel(id);
      closeModal();
      showToast("success", "Imóvel excluído", "Registro removido com sucesso.");
      await refreshAllData();
      goToPage("meus-imoveis");
      } catch (error) {
        showToast("error", "Imóvel", error.message);
      } finally {
        setButtonLoading(button, false);
      }
    });
}

function setupImovelForm() {
  const form = document.getElementById("formCadastroImovel");
  if (!form) return;

  document
    .querySelectorAll("#imovelCaracteristicas .tag-toggle")
    .forEach((label) => {
      const input = label.querySelector("input");
      input?.addEventListener("change", () =>
        label.classList.toggle("on", input.checked),
      );
    });

  document
    .getElementById("imovelImagensInput")
    ?.addEventListener("change", (event) => {
      const preview = document.getElementById("imovelImagensPreview");
      preview.innerHTML = "";
      Array.from(event.target.files || []).forEach((file) => {
        const url = URL.createObjectURL(file);
        preview.insertAdjacentHTML(
          "beforeend",
          `<div class="gallery-item"><img src="${url}" alt="${escapeHtml(file.name)}"></div>`,
        );
      });
    });

  document
    .getElementById("btnCancelarCadastroImovel")
    ?.addEventListener("click", () => {
      resetImovelForm();
      goToPage("meus-imoveis");
    });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = document.getElementById("imovelId").value;
    const payload = coletarPayloadImovel();
    const submitButton = form.querySelector('button[type="submit"]');
    setButtonLoading(
      submitButton,
      true,
      id ?"Salvando..." : "Cadastrando...",
    );

    let registro = null;

    try {
      registro = id ?await updateImovel(id, payload) : await saveImovel(payload);
    } catch (error) {
      showToast("error", "Imovel", error.message);
      setButtonLoading(submitButton, false);
      return;
    }

    const imovelId =
      registro?.id || registro?.imovel?.id || registro?.dados?.id || id;
    const arquivos = document.getElementById("imovelImagensInput").files;

    try {
      await executarPosCadastroImovel({ id, imovelId, arquivos });
    } catch (error) {
      console.warn("Imovel salvo, mas houve falha ao atualizar a tela.", error);
    } finally {
      setButtonLoading(submitButton, false);
    }
  });
}

/* =========================================================================
   9. IMAGENS DO IMÓVEL (Gerenciar imagens + upload no cadastro)
   ========================================================================= */

/** Guarda as imagens escolhidas em memória (URLs locais via
 *  URL.createObjectURL) - nada é enviado a um servidor. */
async function uploadImagem(imovelId, files) {
  const formData = new FormData();

  Array.from(files || []).forEach((file) => {
    formData.append("imagens", file);
  });

  if (!formData.has("imagens")) return null;

  const response = await apiRequest(`/imoveis/${imovelId}/imagens`, {
    method: "POST",
    body: formData,
    isForm: true,
  });

  try {
    await carregarImagensDoImovel(imovelId);
  } catch (error) {
    const imagensRecebidas = extractRecords(response, "imagens").map((imagem) =>
      normalizarImagem(imovelId, imagem),
    );
    const imagensAtuais = state.imagensPorImovel[imovelId] || [];

    state.imagensPorImovel[imovelId] = [...imagensAtuais, ...imagensRecebidas];
    atualizarImagemPrincipalDoImovel(imovelId);
  }

  return response;
}

/** Remove uma imagem - apenas em memória (sem API). */
async function deleteImagem(imagemId) {
  const imovelId = Object.keys(state.imagensPorImovel).find((id) =>
    (state.imagensPorImovel[id] || []).some(
      (img) => String(img.id) === String(imagemId),
    ),
  );

  if (!imovelId) return;

  await apiRequest(`/imoveis/${imovelId}/imagens/${imagemId}`, {
    method: "DELETE",
  });
  await carregarImagensDoImovel(imovelId);
}

/** Define a imagem principal - apenas em memória (sem API). */
async function setPrincipal(imagemId) {
  const imovelId = Object.keys(state.imagensPorImovel).find((id) => {
    const lista = state.imagensPorImovel[id] || [];
    return lista.some(
      (img) => String(img.id) === String(imagemId),
    );
  });

  if (!imovelId) return;

  await apiRequest(`/imoveis/${imovelId}/imagens/${imagemId}/principal`, {
    method: "PUT",
    body: JSON.stringify({}),
  });
  await carregarImagensDoImovel(imovelId);
}

function atualizarImagemPrincipalDoImovel(imovelId) {
  const lista = state.imagensPorImovel[imovelId] || [];
  const principal = lista.find((img) => img.principal) || lista[0];
  const imovel = state.imoveis.find(
    (item) => String(item.id) === String(imovelId),
  );
  if (imovel) imovel.imagem_principal_url = principal ?principal.url : null;
}

function renderGaleriaImagens(imagens) {
  const grid = document.getElementById("galleryImagens");
  const empty = document.getElementById("galleryImagensEmpty");
  if (!grid || !empty) return;

  if (!imagens.length) {
    grid.innerHTML = "";
    empty.style.display = "block";
    empty.textContent = "Nenhuma imagem cadastrada para este imóvel ainda.";
    return;
  }

  empty.style.display = "none";
  grid.innerHTML = imagens
    .map(
      (imagem) => `
      <div class="gallery-item${imagem.principal ?" is-principal" : ""}">
        <img src="${imagem.url}" alt="Foto do imóvel">
        <div class="gallery-overlay">
          <button class="gallery-action principal" title="Definir como capa" data-set-principal="${imagem.id}">
            <i class="fa-solid fa-star"></i>
          </button>
          <button class="gallery-action remove" title="Excluir imagem" data-remove-imagem="${imagem.id}">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      </div>
    `,
    )
    .join("");

  grid.querySelectorAll("[data-set-principal]").forEach((button) => {
    button.addEventListener("click", async () => {
      await setPrincipal(button.dataset.setPrincipal);
      showToast(
        "success",
        "Foto de capa definida",
        "A imagem principal foi atualizada.",
      );
      recarregarGaleriaAtual();
      renderImoveis();
    });
  });

  grid.querySelectorAll("[data-remove-imagem]").forEach((button) => {
    button.addEventListener("click", async () => {
      await deleteImagem(button.dataset.removeImagem);
      showToast("success", "Imagem excluída", "A foto foi removida do imóvel.");
      recarregarGaleriaAtual();
      renderImoveis();
    });
  });
}

function recarregarGaleriaAtual() {
  if (!state.imovelSelecionadoImagens) return;
  const imagens = state.imagensPorImovel[state.imovelSelecionadoImagens] || [];
  renderGaleriaImagens(imagens);
}

function popularSeletorDeImoveis() {
  const select = document.getElementById("gerenciarImagensSelect");
  if (!select) return;
  const valorAtual = select.value;
  select.innerHTML =
    `<option value="">Selecione um imóvel</option>` +
    state.imoveis
      .map(
        (imovel) =>
          `<option value="${imovel.id}">${escapeHtml(imovel.titulo)}</option>`,
      )
      .join("");
  if (valorAtual) select.value = valorAtual;
}

function setupGerenciarImagens() {
  const select = document.getElementById("gerenciarImagensSelect");
  const dropzoneInput = document.getElementById("gerenciarImagensInput");
  const dropzoneLabel = document.getElementById("dropzoneGerenciarImagens");

  select?.addEventListener("change", () => {
    const imovelId = select.value;
    state.imovelSelecionadoImagens = imovelId || null;

    if (!imovelId) {
      dropzoneInput.disabled = true;
      dropzoneLabel.querySelector("span").textContent =
        "Selecione um imóvel acima para habilitar o envio";
      renderGaleriaImagens([]);
      document.getElementById("galleryImagensEmpty").textContent =
        "Selecione um imóvel para visualizar as fotos cadastradas.";
      return;
    }

    dropzoneInput.disabled = false;
    dropzoneLabel.querySelector("span").textContent =
      "PNG ou JPG, várias imagens de uma vez";
    recarregarGaleriaAtual();
  });

  dropzoneInput?.addEventListener("change", async (event) => {
    const files = event.target.files;
    if (!files?.length || !state.imovelSelecionadoImagens) return;

    dropzoneInput.disabled = true;
    try {
      await uploadImagem(state.imovelSelecionadoImagens, files);
    showToast(
      "success",
      "Imagens enviadas",
      "As fotos foram adicionadas ao imóvel.",
    );
      dropzoneInput.value = "";
    recarregarGaleriaAtual();
    renderImoveis();
    } catch (error) {
      showToast("error", "Imagens", error.message);
    } finally {
      dropzoneInput.disabled = false;
    }
  });
}

/* =========================================================================
   10. VISITAS (Minhas visitas)
   ========================================================================= */
function renderVisitas(list = state.visitas) {
  const table = document.getElementById("tableMinhasVisitas");
  if (!table) return;

  renderTextTable(
    table,
    [
      {
        label: "Cliente",
        render: (item) =>
          escapeHtml(
            item.locatario || `Locatário #${item.id_locatario || "-"}`,
          ),
      },
      {
        label: "Imóvel",
        render: (item) =>
          escapeHtml(item.imovel || `Imóvel #${item.id_imovel || "-"}`),
      },
      {
        label: "Data",
        render: (item) => escapeHtml(formatDate(item.data_visita)),
      },
      { label: "Horário", render: (item) => escapeHtml(item.horario || "-") },
      { label: "Telefone", render: (item) => escapeHtml(item.telefone || item.telefone_usuario || "-") },
      { label: "Visitantes", render: (item) => escapeHtml(item.quantidade_pessoas || "1") },
      { label: "Observações", render: (item) => escapeHtml(item.observacoes || "-") },
      { label: "Status", render: (item) => getVisitaStatusBadge(item.status) },
      {
        label: "Ações",
        render: (item) => {
          const status = String(item.status || "").toLowerCase();
          const pendente = status === "pendente";
          const aceita = ["aceita", "aprovada", "visita_liberada"].includes(status);
          return `
            <div class="row-actions">
              ${pendente ?`<button class="edit" title="Aceitar" data-visita-aprovar="${item.id}"><i class="fa-solid fa-check"></i></button>` : ""}
              ${pendente ?`<button class="del" title="Recusar" data-visita-recusar="${item.id}"><i class="fa-solid fa-xmark"></i></button>` : ""}
              ${aceita ?`<button class="view" title="Concluir" data-visita-concluir="${item.id}"><i class="fa-solid fa-flag-checkered"></i></button>` : ""}
            </div>
          `;
        },
      },
    ],
    list,
    "Nenhum dado disponível.",
  );

  const hoje = formatDate(new Date());
  const inicioSemana = new Date();
  inicioSemana.setDate(inicioSemana.getDate() - inicioSemana.getDay());
  const fimSemana = new Date(inicioSemana);
  fimSemana.setDate(fimSemana.getDate() + 6);

  const setStat = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  setStat(
    "visitasHoje",
    state.visitas.filter((v) => formatDate(v.data_visita) === hoje).length,
  );
  setStat(
    "visitasSemana",
    state.visitas.filter((v) => {
      const data = new Date(v.data_visita);
      return data >= inicioSemana && data <= fimSemana;
    }).length,
  );
  setStat(
    "visitasConfirmadas",
    state.visitas.filter(
      (v) => ["aceita", "aprovada"].includes(String(v.status || "").toLowerCase()),
    ).length,
  );
  setStat(
    "visitasCanceladas",
    state.visitas.filter(
      (v) => String(v.status || "").toUpperCase() === "CANCELADA",
    ).length,
  );

  table.querySelectorAll("[data-visita-aprovar]").forEach((btn) => {
    btn.addEventListener("click", () =>
      aprovarVisita(btn.dataset.visitaAprovar),
    );
  });
  table.querySelectorAll("[data-visita-recusar]").forEach((btn) => {
    btn.addEventListener("click", () =>
      recusarVisita(btn.dataset.visitaRecusar),
    );
  });
  table.querySelectorAll("[data-visita-reagendar]").forEach((btn) => {
    btn.addEventListener("click", () =>
      reagendarVisita(btn.dataset.visitaReagendar),
    );
  });
  table.querySelectorAll("[data-visita-concluir]").forEach((btn) => {
    btn.addEventListener("click", () =>
      concluirVisita(btn.dataset.visitaConcluir),
    );
  });
}

async function atualizarStatusVisita(id, action, dados = {}) {
  await apiRequest(`/visitas/${id}/${action}`, {
    method: "PUT",
    body: JSON.stringify(dados),
  });
  await refreshAllData();
}

function atualizarStatusVisitaLocal(id, dados) {
  const visita = state.visitas.find((item) => String(item.id) === String(id));
  if (!visita) return;
  Object.assign(visita, dados);
}

async function aprovarVisita(id) {
  try {
    await atualizarStatusVisita(id, "aceitar");
    showToast("success", "Visita aceita", "O status foi atualizado.");
  } catch (error) {
    showToast("error", "Visita", error.message);
  }
}

function recusarVisita(id) {
  openModal(
    "Recusar visita",
    `
      <form id="recusaForm">
        <div class="field"><label>Motivo (opcional)</label><input name="motivo" placeholder="Ex.: Horário indisponível" /></div>
        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary" style="background: var(--danger);">Recusar visita</button>
        </div>
      </form>
    `,
  );
  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  bindModalForm(async (formData) => {
    await atualizarStatusVisita(id, "recusar", {
      motivo: formData.get("motivo") || undefined,
    });
    closeModal();
    showToast("success", "Visita recusada", "O status foi atualizado.");
  });
}

function reagendarVisita(id) {
  showToast(
    "info",
    "Reagendamento",
    "Ainda nao ha endpoint dedicado para reagendar visitas.",
  );
  return;

  const visita = state.visitas.find((item) => String(item.id) === String(id));
  openModal(
    "Reagendar visita",
    `
      <form id="reagendarForm">
        <div class="field-row">
          <div class="field"><label>Nova data</label><input name="data_visita" type="date" value="${escapeHtml((visita?.data_visita || "").slice(0, 10))}" required /></div>
          <div class="field"><label>Novo horário</label><input name="horario" type="time" value="${escapeHtml(visita?.horario || "")}" required /></div>
        </div>
        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">Reagendar</button>
        </div>
      </form>
    `,
  );
  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  bindModalForm((formData) => {
    atualizarStatusVisita(id, {
      status: "PENDENTE",
      data_visita: formData.get("data_visita"),
      horario: formData.get("horario"),
    });
    closeModal();
    showToast("success", "Visita reagendada", "Aguardando nova aprovação.");
    refreshAllData();
  });
}

async function concluirVisita(id) {
  try {
    await atualizarStatusVisita(id, "concluir");
    showToast("success", "Visita concluida", "Registro atualizado com sucesso.");
  } catch (error) {
    showToast("error", "Visita", error.message);
  }
}

/* =========================================================================
   11. CONTRATOS (somente leitura - visualizar e baixar)
   ========================================================================= */
function renderContratos(list = state.contratos) {
  const table = document.getElementById("tableContratosProprietario");
  if (!table) return;

  renderTextTable(
    table,
    [
      {
        label: "Código",
        render: (item) => escapeHtml(item.codigo || `#${item.id}`),
      },
      {
        label: "Cliente",
        render: (item) => escapeHtml(item.cliente || item.locatario || "-"),
      },
      { label: "Imóvel", render: (item) => escapeHtml(item.imovel || "-") },
      {
        label: "Valor",
        render: (item) =>
          formatCurrency(item.valor ?? item.valor_aluguel ?? item.valor_mensal),
      },
      {
        label: "Início",
        render: (item) => escapeHtml(formatDate(item.data_inicio)),
      },
      { label: "Fim", render: (item) => escapeHtml(formatDate(item.data_fim)) },
      {
        label: "Status",
        render: (item) => getContratoStatusBadge(item.status),
      },
      {
        label: "Ações",
        render: (item) => `
          <div class="row-actions">
            <button class="view" data-contrato-ver="${item.id}"><i class="fa-solid fa-eye"></i></button>
            ${
              item.arquivo_url || item.nome_arquivo
                ?`<a style="width:33px;height:33px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:var(--neutral-bg);color:var(--ink-600);" href="${item.arquivo_url || "#"}" target="_blank" title="Baixar"><i class="fa-solid fa-download"></i></a>`
                : ""
            }
          </div>
        `,
      },
    ],
    list,
    "Nenhum dado disponível.",
  );

  table.querySelectorAll("[data-contrato-ver]").forEach((button) => {
    button.addEventListener("click", () =>
      openContratoDetails(button.dataset.contratoVer),
    );
  });
}

function renderFinanceiro() {
  const resumo = state.financeiro || {};
  const kpis = document.getElementById("proprietarioFinanceKpis");

  if (kpis) {
    kpis.innerHTML = [
      renderFinanceKpi(
        "fa-wallet",
        "Total a receber",
        formatCurrency(resumo.total_a_receber),
        "gold",
      ),
      renderFinanceKpi(
        "fa-circle-check",
        "Total recebido",
        formatCurrency(resumo.total_recebido),
        "green",
      ),
      renderFinanceKpi(
        "fa-clock",
        "Próximos recebimentos",
        formatNumber(resumo.proximos_recebimentos),
        "blue",
      ),
      renderFinanceKpi(
        "fa-file-signature",
        "Contratos ativos",
        formatNumber(resumo.contratos_ativos),
        "navy",
      ),
      renderFinanceKpi(
        "fa-chart-line",
        "Receita mensal",
        formatCurrency(resumo.receita_mensal),
        "green",
      ),
      renderFinanceKpi(
        "fa-percent",
        "Comissão inicial descontada",
        formatCurrency(resumo.comissao_inicial_descontada),
        "gold",
      ),
      renderFinanceKpi(
        "fa-triangle-exclamation",
        "Inadimplência",
        formatNumber(resumo.inadimplencia),
        "red",
      ),
    ].join("");
  }

  renderFinanceBars(
    "proprietarioFinanceMesChart",
    resumo.por_mes,
    (row) => row.mes || "-",
    (row) => row.recebido,
    "Você ainda não possui recebimentos registrados.",
  );
  renderFinanceBars(
    "proprietarioFinanceImovelChart",
    resumo.por_imovel,
    (row) => row.titulo || `Imóvel #${row.id}`,
    (row) => row.recebido,
    "Você ainda não possui receita aprovada por imóvel.",
  );

  renderTextTable(
    document.getElementById("tableRecebimentosProprietario"),
    [
      { label: "Imóvel", render: (item) => escapeHtml(item.imovel || "-") },
      { label: "Locatário", render: (item) => escapeHtml(item.locatario || "-") },
      {
        label: "Contrato",
        render: (item) => escapeHtml(item.contrato_codigo || item.contrato_id || "-"),
      },
      {
        label: "Referência",
        render: (item) => escapeHtml(item.referencia_mes || item.external_reference || "-"),
      },
      {
        label: "Parcela",
        render: (item) => escapeHtml(item.numero_parcela || "-"),
      },
      {
        label: "Aluguel",
        render: (item) => escapeHtml(formatCurrency(item.valor_total ?? item.valor)),
      },
      {
        label: "Comissão",
        render: (item) => escapeHtml(formatCurrency(item.valor_comissao || 0)),
      },
      {
        label: "Valor previsto",
        render: (item) => escapeHtml(formatCurrency(item.valor_proprietario || 0)),
      },
      {
        label: "Status",
        render: (item) =>
          getPagamentoStatusBadge(item.status_exibicao || item.status),
      },
      {
        label: "Vencimento",
        render: (item) => escapeHtml(formatDate(item.vencimento)),
      },
      {
        label: "Pagamento",
        render: (item) => escapeHtml(formatDateTime(item.pago_em || item.criado_em)),
      },
      {
        label: "Detalhes",
        render: (item) => `
          <div class="row-actions">
            <button class="view" data-recebimento-view="${escapeHtml(item.id)}" title="Ver recebimento">
              <i class="fa-solid fa-eye"></i>
            </button>
          </div>
        `,
      },
    ],
    state.recebimentos,
    "Você ainda não possui recebimentos registrados.",
  );

  document
    .querySelectorAll("[data-recebimento-view]")
    .forEach((button) => {
      button.addEventListener("click", () =>
        openRecebimentoDetails(button.dataset.recebimentoView),
      );
    });
}

function openRecebimentoDetails(id) {
  const pagamento = state.recebimentos.find(
    (item) => String(item.id) === String(id),
  );

  if (!pagamento) {
    showToast("error", "Recebimento", "Não foi possível localizar este pagamento.");
    return;
  }

  const primeiraComissao = Number(pagamento.valor_comissao || 0) > 0;

  openModal(
    `Recebimento #${escapeHtml(pagamento.id)}`,
    `
      ${buildDetailGrid([
        { label: "Imóvel", value: escapeHtml(pagamento.imovel || "-") },
        { label: "Locatário", value: escapeHtml(pagamento.locatario || "-") },
        { label: "Contrato", value: escapeHtml(pagamento.contrato_codigo || pagamento.contrato_id || "-") },
        { label: "Referência", value: escapeHtml(pagamento.referencia_mes || "-") },
        { label: "Parcela", value: escapeHtml(pagamento.numero_parcela || "-") },
        { label: "Valor do aluguel", value: escapeHtml(formatCurrency(pagamento.valor_total ?? pagamento.valor)) },
        { label: "Comissão da plataforma", value: escapeHtml(formatCurrency(pagamento.valor_comissao || 0)) },
        { label: "Valor previsto ao proprietário", value: escapeHtml(formatCurrency(pagamento.valor_proprietario || 0)) },
        { label: "Status", value: getPagamentoStatusBadge(pagamento.status_exibicao || pagamento.status) },
        { label: "Forma", value: escapeHtml(pagamento.forma_pagamento || pagamento.metodo || "-") },
      ])}
      <div class="finance-highlight" style="margin-top:18px;">
        <strong>${primeiraComissao ? "Primeiro pagamento" : "Pagamento mensal"}</strong>
        <p class="finance-note">
          ${primeiraComissao
            ? "Comissão do Primeiro Pagamento aplicada uma única vez neste contrato."
            : "Comissão do Primeiro Pagamento: não aplicada."}
        </p>
      </div>
    `,
    `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
  );
  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
}

function openContratoDetails(id) {
  const contrato = state.contratos.find(
    (item) => String(item.id) === String(id),
  );
  if (!contrato) {
    showToast("error", "Contrato", "Não foi possível localizar este contrato.");
    return;
  }
  openModal(
    contrato.codigo || `Contrato #${id}`,
    buildDetailGrid([
      { label: "Imóvel", value: escapeHtml(contrato.imovel || "-") },
      {
        label: "Cliente",
        value: escapeHtml(contrato.cliente || contrato.locatario || "-"),
      },
      { label: "Início", value: escapeHtml(formatDate(contrato.data_inicio)) },
      { label: "Fim", value: escapeHtml(formatDate(contrato.data_fim)) },
      { label: "Status", value: escapeHtml(contrato.status || "-") },
      {
        label: "Arquivo",
        value: escapeHtml(contrato.nome_arquivo || "Nenhum arquivo"),
      },
    ]),
    `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
  );
  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
}

/* =========================================================================
   12. MEU PERFIL
   ========================================================================= */
function renderPerfil() {
  const perfil = state.perfil || {};
  const nomeDisplay = document.getElementById("perfilNomeDisplay");
  const emailDisplay = document.getElementById("perfilEmailDisplay");
  const avatar = document.getElementById("perfilAvatarPreview");

  if (nomeDisplay)
    nomeDisplay.textContent = perfil.nome || "Usuário autenticado";
  if (emailDisplay) emailDisplay.textContent = perfil.email || "?";

  const nome = perfil.nome || "Usuário";
  const initials =
    nome
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "PC";
  const svg = encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96">
      <rect width="100%" height="100%" rx="48" fill="#173064"/>
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="32" font-weight="700" fill="#E6C878">${initials}</text>
    </svg>
  `);
  if (avatar)
    avatar.src =
      perfil.foto_url || perfil.foto_perfil || `data:image/svg+xml;charset=UTF-8,${svg}`;

  const set = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.value = value ?? "";
  };
  set("perfilNome", perfil.nome);
  set("perfilEmail", perfil.email);
  set("perfilTelefone", perfil.telefone);
  set("perfilCpf", perfil.cpf);
}

/** Atualiza nome/e-mail/telefone/senha - apenas em memória (sem API). */
function updatePerfil(payload) {
  state.perfil = { ...(state.perfil || {}), ...payload };
  atualizarUsuarioLocal(state.perfil);
  return state.perfil;
}

function setupPerfilForms() {
  document.getElementById("formPerfil")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = {
      nome: document.getElementById("perfilNome").value.trim(),
      email: document.getElementById("perfilEmail").value.trim(),
      telefone: document.getElementById("perfilTelefone").value.trim(),
      cpf: document.getElementById("perfilCpf").value.trim(),
    };

    try {
      await apiRequest("/usuarios/me", {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      updatePerfil(payload);
      showToast(
        "success",
        "Perfil atualizado",
        "Seus dados foram salvos com sucesso.",
      );
      await loadPerfil();
      renderProfileHeader();
      renderPerfil();
    } catch (error) {
      showToast("error", "Perfil", error.message);
    }
  });

  document
    .getElementById("formAlterarSenha")
    ?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const senhaAtual = document.getElementById("senhaAtual").value;
      const novaSenha = document.getElementById("novaSenha").value;
      const confirmar = document.getElementById("confirmarNovaSenha").value;

      if (!senhaAtual || !novaSenha || !confirmar) {
        showToast("error", "Senha", "Preencha todos os campos de senha.");
        return;
      }

      if (novaSenha !== confirmar) {
        showToast(
          "error",
          "Senha",
          "A confirmação não coincide com a nova senha.",
        );
        return;
      }

      try {
        await apiRequest("/usuarios/senha", {
          method: "PUT",
          body: JSON.stringify({
            senha_atual: senhaAtual,
            nova_senha: novaSenha,
            confirmacao: confirmar,
          }),
        });

        showToast(
          "success",
          "Senha atualizada",
          "Sua senha foi alterada com sucesso.",
        );
        event.target.reset();
      } catch (error) {
        showToast("error", "Senha", error.message);
      }
    });

  document
    .getElementById("perfilAvatarInput")
    ?.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;

      const formData = new FormData();
      formData.append("foto", file);

      try {
        const resultado = await apiRequest("/usuarios/me/foto", {
          method: "PUT",
          body: formData,
          isForm: true,
        });

        updatePerfil({
          foto_url: resultado.foto_url,
          foto_perfil: resultado.foto_perfil || resultado.foto_url,
        });
        renderPerfil();
        renderProfileHeader();
        showToast(
          "success",
          "Foto atualizada",
          "Sua foto de perfil foi salva com sucesso.",
        );
        event.target.value = "";
      } catch (error) {
        showToast("error", "Foto de perfil", error.message);
      }
    });
}

/* =========================================================================
   13. NAVEGAÇÃO, FILTROS E BUSCA
   ========================================================================= */
function goToPage(pageKey) {
  document
    .querySelectorAll(".page")
    .forEach((page) => page.classList.remove("active"));
  document.getElementById(`page-${pageKey}`)?.classList.add("active");

  document
    .querySelectorAll(".nav-item[data-page]")
    .forEach((item) => item.classList.remove("active"));
  document
    .querySelector(`.nav-item[data-page="${pageKey}"]`)
    ?.classList.add("active");

  if (
    pageKey === "cadastrar-imovel" &&
    !document.getElementById("imovelId").value
  ) {
    resetImovelForm();
  }
}

function matchesGlobalSearch(term, values) {
  return values
    .filter((value) => value !== undefined && value !== null && value !== "")
    .some((value) => String(value).toLowerCase().includes(term));
}

function filterCollection(collection, term, getValues) {
  if (!term) return collection;
  return collection.filter((item) =>
    matchesGlobalSearch(term, getValues(item)),
  );
}

function applyGlobalSearch() {
  const page = document.querySelector(".page.active")?.id;
  const term =
    document.getElementById("globalSearch")?.value.trim().toLowerCase() || "";

  if (!term) {
    renderDashboard();
    renderImoveis();
    renderVisitas();
    renderContratos();
    renderFinanceiro();
    return;
  }

  switch (page) {
    case "page-meus-imoveis":
    case "page-dashboard":
      renderImoveis(
        filterCollection(state.imoveis, term, (item) => [
          item.titulo,
          item.bairro,
          item.cidade,
          item.tipo,
          item.status,
          item.id,
        ]),
      );
      break;
    case "page-minhas-visitas":
      renderVisitas(
        filterCollection(state.visitas, term, (v) => [
          v.imovel,
          v.locatario,
          v.status,
          v.id,
        ]),
      );
      break;
    case "page-contratos":
      renderContratos(
        filterCollection(state.contratos, term, (c) => [
          c.codigo,
          c.imovel,
          c.locatario,
          c.status,
          c.id,
        ]),
      );
      break;
    case "page-financeiro":
      {
        const original = state.recebimentos;
        state.recebimentos = filterCollection(state.recebimentos, term, (item) => [
          item.imovel,
          item.locatario,
          item.contrato_codigo,
          item.status,
          item.status_exibicao,
          item.referencia_mes,
          item.numero_parcela,
          item.vencimento,
          item.external_reference,
        ]);
        renderFinanceiro();
        state.recebimentos = original;
      }
      break;
    default:
      break;
  }
}

function aplicarFiltroDashboardImoveis() {
  const status = getActiveChipLabel("dashboardImoveisStatusFilter");
  const rows = state.imoveis.filter((item) => imovelPassaStatus(item, status));

  renderImovelRow(
    document.getElementById("tableImoveisDash"),
    rows.slice(0, 6),
  );
}

function aplicarFiltrosMeusImoveis() {
  const status = getActiveChipLabel("meusImoveisStatusFilter");
  const ordenacao = getActiveChipLabel("meusImoveisOrdenacaoFilter");
  const tipo = document.getElementById("filtroTipoImovel")?.value || "";
  const cidade = document.getElementById("filtroCidadeImovel")?.value || "";

  const rows = state.imoveis.filter((item) => {
    const passaStatus = imovelPassaStatus(item, status);
    const passaTipo = !tipo || item.tipo === tipo;
    const passaCidade = !cidade || item.cidade === cidade;

    return passaStatus && passaTipo && passaCidade;
  });

  renderImoveis(ordenarImoveis(rows, ordenacao));
}

function attachFilters() {
  document
    .getElementById("dashboardImoveisStatusFilter")
    ?.querySelectorAll(".chip")
    .forEach((button) => {
      button.addEventListener("click", () => {
        setActiveChip(button);
        aplicarFiltroDashboardImoveis();
      });
    });

  document
    .getElementById("meusImoveisStatusFilter")
    ?.querySelectorAll(".chip")
    .forEach((button) => {
      button.addEventListener("click", () => {
        setActiveChip(button);
        aplicarFiltrosMeusImoveis();
      });
    });

  document
    .getElementById("meusImoveisOrdenacaoFilter")
    ?.querySelectorAll(".chip")
    .forEach((button) => {
      button.addEventListener("click", () => {
        setActiveChip(button);
        aplicarFiltrosMeusImoveis();
      });
    });

  document
    .getElementById("visitasStatusFilter")
    ?.querySelectorAll(".chip")
    .forEach((button) => {
      button.addEventListener("click", () => {
        document
          .getElementById("visitasStatusFilter")
          .querySelectorAll(".chip")
          .forEach((c) => c.classList.remove("active"));
        button.classList.add("active");
        const label = button.textContent.trim().toLowerCase();
        const map = {
          todas: null,
          pendentes: "pendente",
          aprovadas: "aprovada",
          "concluídas": "realizada",
          canceladas: "cancelada",
        };
        const status = map[label];
        renderVisitas(
          status
            ?state.visitas.filter(
                (v) => String(v.status || "").toLowerCase() === status,
              )
            : state.visitas,
        );
      });
    });

  document
    .getElementById("contratosStatusFilter")
    ?.querySelectorAll(".chip")
    .forEach((button) => {
      button.addEventListener("click", () => {
        document
          .getElementById("contratosStatusFilter")
          .querySelectorAll(".chip")
          .forEach((c) => c.classList.remove("active"));
        button.classList.add("active");
        const label = button.textContent.trim().toLowerCase();
        const map = { todos: null, ativos: "ativo", encerrados: "encerrado" };
        const status = map[label];
        renderContratos(
          status
            ?state.contratos.filter(
                (c) => String(c.status || "").toLowerCase() === status,
              )
            : state.contratos,
        );
      });
    });

  document
    .getElementById("filtroTipoImovel")
    ?.addEventListener("change", aplicarFiltrosMeusImoveis);

  document
    .getElementById("filtroCidadeImovel")
    ?.addEventListener("change", aplicarFiltrosMeusImoveis);

  document
    .getElementById("globalSearch")
    ?.addEventListener("input", applyGlobalSearch);
}

function popularFiltroCidades() {
  const select = document.getElementById("filtroCidadeImovel");
  if (!select) return;
  const cidades = [
    ...new Set(state.imoveis.map((i) => i.cidade).filter(Boolean)),
  ].sort();
  select.innerHTML =
    `<option value="">Todas as cidades</option>` +
    cidades
      .map(
        (cidade) =>
          `<option value="${escapeHtml(cidade)}">${escapeHtml(cidade)}</option>`,
      )
      .join("");
}

function setupNavigation() {
  document
    .querySelectorAll(".nav-item[data-page] > .nav-link")
    .forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        goToPage(link.parentElement.dataset.page);
      });
    });

  document.querySelectorAll("[data-page-link]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      goToPage(link.dataset.pageLink);
    });
  });

  document.getElementById("collapseBtn")?.addEventListener("click", () => {
    document.getElementById("sidebar")?.classList.toggle("collapsed");
  });

  document.getElementById("hamburgerBtn")?.addEventListener("click", () => {
    document.getElementById("sidebar")?.classList.add("mobile-open");
    document.getElementById("sidebarBackdrop")?.classList.add("show");
  });

  document.getElementById("sidebarBackdrop")?.addEventListener("click", () => {
    document.getElementById("sidebar")?.classList.remove("mobile-open");
    document.getElementById("sidebarBackdrop")?.classList.remove("show");
  });

  document.getElementById("logoutBtn")?.addEventListener("click", (event) => {
    event.preventDefault();
    logout();
  });
  document.getElementById("logoutBtn2")?.addEventListener("click", (event) => {
    event.preventDefault();
    logout();
  });

  document.querySelectorAll("[data-dd]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const dropdown = document.getElementById(button.dataset.dd);
      document.querySelectorAll(".dropdown").forEach((item) => {
        if (item !== dropdown) item.classList.remove("open");
      });
      dropdown?.classList.toggle("open");
    });
  });

  document.addEventListener("click", () => {
    document
      .querySelectorAll(".dropdown")
      .forEach((item) => item.classList.remove("open"));
  });

  document.querySelectorAll(".settings-nav button").forEach((button) => {
    button.addEventListener("click", () => {
      document
        .querySelectorAll(".settings-nav button")
        .forEach((b) => b.classList.remove("active"));
      document
        .querySelectorAll(".settings-panel")
        .forEach((p) => p.classList.remove("active"));
      button.classList.add("active");
      document.getElementById(button.dataset.settings)?.classList.add("active");
    });
  });

  document.querySelectorAll("[data-switch]").forEach((sw) => {
    sw.addEventListener("click", () => sw.classList.toggle("on"));
  });

  document
    .getElementById("btnSalvarNotificacoes")
    ?.addEventListener("click", (event) =>
      salvarConfiguracoesPrivacidade(event.currentTarget),
    );
  document
    .getElementById("savePrivacyPrefs")
    ?.addEventListener("click", (event) =>
      salvarConfiguracoesPrivacidade(event.currentTarget),
    );
  document
    .getElementById("btnExportarDados")
    ?.addEventListener("click", (event) => baixarMeusDados(event.currentTarget));
  document
    .getElementById("btnExcluirConta")
    ?.addEventListener("click", abrirConfirmacaoExclusaoConta);
}

function renderProfileHeader() {
  const user = state.perfil || getStoredUser();
  const name = user?.nome || "Usuário autenticado";
  const initials =
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "PC";
  const svg = encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" width="80" height="80">
      <rect width="100%" height="100%" rx="18" fill="#173064"/>
      <text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#E6C878">${initials}</text>
    </svg>
  `);
  const avatar = document.querySelector(".profile-trigger .avatar");
  const strong = document.querySelector(".profile-meta strong");
  if (avatar) {
    avatar.src =
      user?.foto_url || user?.foto_perfil || `data:image/svg+xml;charset=UTF-8,${svg}`;
    avatar.alt = name;
  }
  if (strong) strong.textContent = name;
}

function updateNotificationPlaceholders() {
  document
    .querySelectorAll(".icon-btn .count")
    .forEach((count) => (count.textContent = "0"));
  const html = `
    <div class="dropdown-item">
      <div class="dot-ico" style="background: var(--neutral-bg); color: var(--ink-600);"><i class="fa-solid fa-circle-info"></i></div>
      <div><p>Nenhuma notificação no momento.</p><time>-</time></div>
    </div>
  `;
  const notifList = document.getElementById("notifList");
  const msgList = document.getElementById("msgList");
  if (notifList) notifList.innerHTML = html;
  if (msgList) msgList.innerHTML = html;
}

/* =========================================================================
   14. ATUALIZAÇÃO GERAL E INICIALIZAÇÃO
   ========================================================================= */
async function refreshAllData(options = {}) {
  const { showErrors = true } = options;

  showLoadingState();

  try {
    await Promise.all([
      loadImoveis(),
      loadVisitas(),
      loadContratos(),
      loadFinanceiro(),
      loadPerfil(),
      loadConfiguracoes(),
    ]);
    await loadDashboard();

    popularSeletorDeImoveis();
    popularFiltroCidades();
    renderProfileHeader();
    updateNotificationPlaceholders();
    renderDashboard();
    renderImoveis();
    renderVisitas();
    renderContratos();
    renderFinanceiro();
    renderPerfil();
    renderConfiguracoesPrivacidade();
    return true;
  } catch (error) {
    if (showErrors) {
      showToast("error", "Carregamento", error.message);
    } else {
      console.warn("Falha ao atualizar dados apos uma operacao concluida.", error);
    }
    return false;
  } finally {
    hideLoadingState();
  }
}

async function init() {
  if (!ensureAuthenticated()) return;

  setupNavigation();
  attachFilters();
  setupImovelForm();
  setupGerenciarImagens();
  setupPerfilForms();

  await refreshAllData();
}

window.showToast = showToast;
window.addEventListener("load", init);
