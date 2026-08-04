const API_URL = window.PortaCertaConfig.API_URL;
const resolvePath = window.PortaCertaConfig.resolvePath;
const publicErrorMessage = window.PortaCertaConfig.getPublicErrorMessage;
const API_ORIGIN = new URL(API_URL).origin;

const state = {
  dashboard: null,
  usuarios: [],
  proprietarios: [],
  locatarios: [],
  imoveis: [],
  contratos: [],
  visitas: [],
  pagamentos: [],
  financeiroAdmin: null,
  perfil: null,
  configuracoesAdmin: null,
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

function showLoading() {
  loadingOverlay.classList.add("show");
}

function hideLoading() {
  loadingOverlay.classList.remove("show");
}

function showToast(type, title, message) {
  const stack = document.getElementById("toastStack");
  const toast = document.createElement("div");
  const safeMessage = publicErrorMessage(message);
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <i class="fa-solid ${toastIcons[type]} t-icon"></i>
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
  return number.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDate(value) {
  if (!value) return "Nenhum dado disponível";
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString("pt-BR");
}

function formatDateTime(value) {
  if (!value) return "Nenhum dado disponível";
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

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

function chipLabel(button) {
  return normalizeFilterText(button?.textContent || "");
}

function setActiveChip(button) {
  const group = button.closest(".filter-chips");

  group
    ?.querySelectorAll(".chip")
    .forEach((chip) => chip.classList.remove("active"));
  button.classList.add("active");
}

function bindChipGroup(groupId, handler) {
  document
    .getElementById(groupId)
    ?.querySelectorAll(".chip")
    .forEach((button) => {
      button.addEventListener("click", () => {
        setActiveChip(button);
        handler(chipLabel(button), button);
      });
    });
}

function matchesNormalized(value, expected) {
  return normalizeFilterText(value) === normalizeFilterText(expected);
}

function matchesAnyNormalized(value, options) {
  const normalized = normalizeFilterText(value);
  return options.some((option) => normalized === normalizeFilterText(option));
}

function updateTableFoot(sectionId, visible, total, label) {
  const section = document.getElementById(sectionId);
  const target = section?.querySelector(".table-foot span");

  if (target) {
    target.textContent = `Mostrando ${visible} de ${total} ${label}`;
  }
}

function sortedByText(items, getter) {
  return [...items].sort((a, b) =>
    String(getter(a) || "").localeCompare(String(getter(b) || ""), "pt-BR", {
      sensitivity: "base",
    }),
  );
}

function sortedByNumber(items, getter, desc = false) {
  return [...items].sort((a, b) => {
    const left = Number(getter(a) || 0);
    const right = Number(getter(b) || 0);
    return desc ?right - left : left - right;
  });
}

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

  if (response.status === 401 && options.preserveSessionOn401) {
    const message = publicErrorMessage(
      payload,
      "NÃ£o foi possivel concluir sua solicitacao.",
    );
    const error = new Error(message);
    error.status = response.status;
    error.payload = payload;
    throw error;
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

  if (response.status === 403) {
    showToast(
      "error",
      "Acesso negado",
      "Voce nao tem permissao para acessar a area administrativa.",
    );
    window.setTimeout(redirectToAllowedArea, 1200);
    const error = new Error(
      payload?.mensagem || "Acesso negado a area administrativa.",
    );
    error.status = 403;
    error.payload = payload;
    throw error;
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

/**
 * Extrai a lista de registros de uma resposta da API que pode vir tanto
 * como array puro quanto embrulhada num objeto (ex.: GET /locatarios ->
 * {"sucesso":true,"locatarios":[...]}, no mesmo padrão já usado pela API
 * em outras rotas como /admin/dashboard -> {"sucesso":true,"dashboard":{}}
 * e /usuarios/login -> {"sucesso":true,"usuario":{}}). Sem isso, `state[key]`
 * acabava recebendo o objeto inteiro em vez do array, e a tabela renderizava
 * "Nenhum dado disponível" mesmo com registros existindo no banco.
 */
function extractRecords(response, key) {
  if (Array.isArray(response)) return response;
  if (!response || typeof response !== "object") return [];
  if (Array.isArray(response[key])) return response[key];
  if (Array.isArray(response.transacoes)) return response.transacoes;
  if (Array.isArray(response.dados)) return response.dados;
  if (Array.isArray(response.data)) return response.data;
  return [];
}

async function safeLoad(key, endpoint) {
  try {
    const response = await apiRequest(endpoint);
    state[key] = extractRecords(response, key);
    return true;
  } catch (error) {
    state[key] = [];
    showToast("warning", "Carga parcial", error.message);
    return false;
  }
}

async function loadDashboard() {
  try {
    const response = await apiRequest("/admin/dashboard");
    state.dashboard = response?.dashboard ?? response ?? null;
  } catch (error) {
    state.dashboard = null;
    showToast("warning", "Dashboard parcial", error.message);
  }
}

async function loadImoveisImages() {
  const enriched = await Promise.all(
    state.imoveis.map(async (imovel) => {
      try {
        const imagensResponse = await apiRequest(`/imoveis/${imovel.id}/imagens`);
        const imagens = imagensResponse.map((imagem) => ({
          ...imagem,
          url: normalizeUploadUrl(
            imagem.url ||
              imagem.arquivo_url ||
              `/uploads/imoveis/${imovel.id}/${imagem.arquivo}`,
          ),
        }));
        const principal =
          imagens.find((imagem) => Boolean(imagem.principal)) || imagens[0];

        return {
          ...imovel,
          imagens,
          imagem_principal_url: principal?.url || null,
        };
      } catch (error) {
        return {
          ...imovel,
          imagens: [],
          imagem_principal_url: null,
        };
      }
    }),
  );

  state.imoveis = enriched;
}

function ensureAuthenticated() {
  if (!getToken()) {
    window.location.href = "../login/index.html";
    return false;
  }

  if (getNormalizedPerfil() !== "admin") {
    redirectToAllowedArea();
    return false;
  }

  return true;
}

function buildProfileAvatar(name) {
  const initials =
    String(name || "Usuário")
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

  return `data:image/svg+xml;charset=UTF-8,${svg}`;
}

function getUserByReference(person) {
  return state.usuarios.find((user) => {
    const personUserId = person?.usuario_id ?? person?.user_id;

    return (
      String(user.id) === String(personUserId ?? person?.id) ||
      (person?.email &&
        String(user.email || "").toLowerCase() ===
          String(person.email).toLowerCase())
    );
  });
}

function getUserPhotoUrl(person) {
  const linkedUser = getUserByReference(person) || {};
  const photoUrl =
    person?.foto_url ||
    person?.foto_perfil ||
    person?.foto ||
    person?.avatar ||
    linkedUser.foto_url ||
    linkedUser.foto_perfil ||
    linkedUser.foto ||
    linkedUser.avatar;

  return normalizeUploadUrl(photoUrl) || photoUrl || null;
}

function renderUserPhotoName(person, fallbackRole = "") {
  const name = person?.nome || "Usuário";
  const photoUrl = getUserPhotoUrl(person);
  const fallbackAvatar = buildProfileAvatar(name);
  const imageUrl = photoUrl || fallbackAvatar;
  const subtitle = fallbackRole || `#${person?.id ?? "-"}`;

  return `
    <div class="user-cell">
      <img
        class="user-photo"
        src="${escapeHtml(imageUrl)}"
        alt="Foto de ${escapeHtml(name)}"
        onerror="this.onerror=null;this.src='${escapeHtml(fallbackAvatar)}';"
      />
      <div class="cell-title">
        <strong>${escapeHtml(name)}</strong>
        <span>${escapeHtml(subtitle)}</span>
      </div>
    </div>
  `;
}

function getQuantidadeImoveis(proprietario) {
  const quantidade = Number(proprietario?.quantidade_imoveis ?? 0);

  return Number.isFinite(quantidade) ? quantidade : 0;
}

async function loadPerfil() {
  state.perfil = await apiRequest("/usuarios/me");
  atualizarUsuarioLocal(state.perfil);
  return state.perfil;
}

async function loadAdminConfiguracoes() {
  const response = await apiRequest("/admin/configuracoes");
  state.configuracoesAdmin = response?.configuracoes || response || null;
  return state.configuracoesAdmin;
}

async function loadFinanceiroAdmin() {
  const response = await apiRequest("/admin/financeiro/resumo");
  state.financeiroAdmin = response?.resumo || response || {};
  return state.financeiroAdmin;
}

function setInputValue(id, value) {
  const input = document.getElementById(id);

  if (input) {
    input.value = value ?? "";
  }
}

function setAdminSwitch(key, value) {
  const sw = document.querySelector(`[data-admin-config="${key}"]`);

  if (sw) {
    sw.classList.toggle("on", Boolean(value));
  }
}

function getAdminSwitch(key) {
  return Boolean(
    document
      .querySelector(`[data-admin-config="${key}"]`)
      ?.classList.contains("on"),
  );
}

function renderAdminConfiguracoes() {
  const config = state.configuracoesAdmin || {};
  const mercadoPago = config.mercado_pago || {};

  setInputValue("adminMpPublicKey", mercadoPago.public_key);
  setInputValue("adminMpWebhook", mercadoPago.webhook);

  const ambiente = document.getElementById("adminMpAmbiente");
  if (ambiente) {
    ambiente.value = mercadoPago.ambiente || "production";
  }
}

function renderProfile() {
  const user = state.perfil || getStoredUser();
  const name = user?.nome || "Usuário autenticado";
  const role = user?.perfil || "Perfil não informado";
  const fotoUrl = user?.foto_url || user?.foto_perfil;

  const avatar = document.querySelector(".profile-trigger .avatar");
  const strong = document.querySelector(".profile-meta strong");
  const span = document.querySelector(".profile-meta span");

  if (avatar) {
    avatar.src = fotoUrl || buildProfileAvatar(name);
    avatar.alt = name;
  }

  if (strong) strong.textContent = name;
  if (span) span.textContent = role;
}

async function uploadFotoPerfil(file) {
  const formData = new FormData();
  formData.append("foto", file);

  const resultado = await apiRequest("/usuarios/me/foto", {
    method: "PUT",
    body: formData,
    isForm: true,
  });

  state.perfil = {
    ...(state.perfil || getStoredUser() || {}),
    foto_url: resultado.foto_url,
    foto_perfil: resultado.foto_perfil || resultado.foto_url,
  };

  atualizarUsuarioLocal(state.perfil);
  renderProfile();

  return state.perfil;
}

function openAdminProfileModal() {
  const user = state.perfil || getStoredUser() || {};
  const name = user.nome || "Usuário autenticado";
  const email = user.email || "E-mail não informado";
  const role = user.perfil || "Perfil não informado";
  const avatarUrl = user.foto_url || user.foto_perfil || buildProfileAvatar(name);

  openModal(
    "Meu perfil",
    `
      <div class="profile-upload-modal">
        <div class="profile-upload-preview">
          <img id="adminPerfilAvatarPreview" src="${escapeHtml(avatarUrl)}" alt="Foto de perfil" />
          <label class="btn btn-gold" for="adminPerfilAvatarInput">
            <i class="fa-solid fa-camera"></i> Alterar foto
          </label>
          <input id="adminPerfilAvatarInput" type="file" accept="image/*" hidden />
        </div>
        ${buildDetailGrid([
          { label: "Nome", value: escapeHtml(name) },
          { label: "E-mail", value: escapeHtml(email) },
          { label: "Perfil", value: escapeHtml(role) },
        ])}
      </div>
    `,
    `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);

  modalBox
    .querySelector("#adminPerfilAvatarInput")
    ?.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];

      if (!file) return;

      try {
        const perfil = await uploadFotoPerfil(file);
        const preview = modalBox.querySelector("#adminPerfilAvatarPreview");
        if (preview) {
          preview.src =
            perfil.foto_url || perfil.foto_perfil || buildProfileAvatar(perfil.nome);
        }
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

function updateNotificationPlaceholders() {
  document.querySelectorAll(".icon-btn .count").forEach((count) => {
    count.textContent = "0";
  });

  const notificationHtml = `
    <div class="dropdown-item">
      <div class="dot-ico" style="background: var(--neutral-bg); color: var(--ink-600);">
        <i class="fa-solid fa-circle-info"></i>
      </div>
      <div>
        <p>Nenhuma notificação no momento.</p>
        <time>Nenhum dado disponível</time>
      </div>
    </div>
  `;

  const notifList = document.getElementById("notifList");
  const msgList = document.getElementById("msgList");

  if (notifList) notifList.innerHTML = notificationHtml;
  if (msgList) msgList.innerHTML = notificationHtml;
}

function countImoveisByStatus(status) {
  return state.imoveis.filter(
    (imovel) =>
      String(imovel.status || "").toLowerCase() === status.toLowerCase(),
  ).length;
}

function countVisitasByStatus(status) {
  const normalizedTarget = String(status || "").toLowerCase();

  return state.visitas.filter(
    (visita) => {
      const normalized = String(visita.status || "").toLowerCase();

      if (normalizedTarget === "aprovada") {
        return normalized === "aprovada" || normalized === "aceita";
      }

      return normalized === normalizedTarget;
    },
  ).length;
}

function renderDashboardKpis() {
  const kpiValues = document.querySelectorAll("#kpiGrid .kpi-value");
  const dashboard = state.dashboard || {};
  const values = [
    dashboard.usuarios ?? state.usuarios.length,
    dashboard.imoveis ?? state.imoveis.length,
    countImoveisByStatus("alugado"),
    countImoveisByStatus("vendido"),
    dashboard.visitas ?? state.visitas.length,
    dashboard.pagamentos ?? countVisitasByStatus("AGUARDANDO_PAGAMENTO"),
  ];

  kpiValues.forEach((element, index) => {
    element.textContent = formatNumber(values[index] ?? 0);
  });
}

function renderStatRow(sectionId, values) {
  const section = document.getElementById(sectionId);
  if (!section) return;

  const numbers = section.querySelectorAll(".stat-card .num");
  values.forEach((value, index) => {
    if (numbers[index]) {
      numbers[index].textContent = value;
    }
  });
}

function renderMiniList(target, items, renderer, emptyMessage) {
  if (!target) return;

  if (!items.length) {
    target.innerHTML = `
      <div class="mini-item">
        <div class="info">
          <strong>${escapeHtml(emptyMessage)}</strong>
          <span>Nenhum dado disponível</span>
        </div>
      </div>
    `;
    return;
  }

  target.innerHTML = items.map(renderer).join("");
}

function renderTextTable(target, columns, rows, emptyMessage) {
  if (!target) return;

  const head = columns
    .map((column) => `<th>${escapeHtml(column.label)}</th>`)
    .join("");

  if (!rows.length) {
    target.innerHTML = `
      <thead><tr>${head}</tr></thead>
      <tbody>
        <tr>
          <td colspan="${columns.length}" style="text-align:center;">${escapeHtml(emptyMessage)}</td>
        </tr>
      </tbody>
    `;
    return;
  }

  const body = rows
    .map(
      (row) => `
        <tr>
          ${columns.map((column) => `<td>${column.render(row)}</td>`).join("")}
        </tr>
      `,
    )
    .join("");

  target.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
}

function statusBadge(label, cls = "badge-gray") {
  return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
}

function getPerfilBadge(perfil) {
  const normalized = String(perfil || "").toLowerCase();

  if (normalized === "proprietario") {
    return statusBadge("Proprietário", "badge-navy");
  }

  if (normalized === "locatario") {
    return statusBadge("Locatário", "badge-gray");
  }

  if (normalized === "admin") {
    return statusBadge("Administrador", "badge-red");
  }

  return statusBadge("Perfil não informado", "badge-gray");
}

function getImovelStatusBadge(status) {
  const normalized = String(status || "").toLowerCase();
  const meta = {
    disponível: ["Disponível", "badge-green"],
    disponivel: ["Disponível", "badge-green"],
    alugado: ["Alugado", "badge-blue"],
    vendido: ["Vendido", "badge-navy"],
    negociação: ["Negociação", "badge-amber"],
    negociacao: ["Negociação", "badge-amber"],
  };

  const [label, cls] = meta[normalized] || [
    status || "Sem status",
    "badge-gray",
  ];
  return statusBadge(label, cls);
}

function getVisitaStatusBadge(status) {
  const normalized = String(status || "").toUpperCase();
  const meta = {
    PENDENTE: ["Pendente", "badge-amber"],
    APROVADA: ["Aprovada", "badge-green"],
    ACEITA: ["Aprovada", "badge-green"],
    RECUSADA: ["Recusada", "badge-red"],
    CANCELADA: ["Cancelada", "badge-red"],
    VISITA_LIBERADA: ["Visita liberada", "badge-blue"],
    REALIZADA: ["Realizada", "badge-navy"],
    AGUARDANDO_PAGAMENTO: ["Aguardando pagamento", "badge-blue"],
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
    finalizado: ["Finalizado", "badge-gray"],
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
    approved: ["Aprovado", "badge-green"],
    aprovado: ["Aprovado", "badge-green"],
    pending: ["Pendente", "badge-amber"],
    pendente: ["Pendente", "badge-amber"],
    in_process: ["Em análise", "badge-blue"],
    overdue: ["Atrasado", "badge-red"],
    rejected: ["Recusado", "badge-red"],
    cancelled: ["Cancelado", "badge-gray"],
    cancelado: ["Cancelado", "badge-gray"],
    refunded: ["Estornado", "badge-gray"],
    estornado: ["Estornado", "badge-gray"],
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

function renderAdminFinanceiro() {
  const resumo = state.financeiroAdmin || {};
  const target = document.getElementById("adminFinanceKpis");
  if (target) {
    target.innerHTML = [
      renderFinanceKpi(
        "fa-sack-dollar",
        "Receita total da plataforma",
        formatCurrency(resumo.receita_plataforma),
      ),
      renderFinanceKpi(
        "fa-percent",
        "Comissões do primeiro pagamento",
        formatCurrency(resumo.comissoes_primeiro_pagamento),
        "gold",
      ),
      renderFinanceKpi(
        "fa-circle-check",
        "Pagamentos aprovados",
        formatNumber(resumo.pagamentos_aprovados),
        "green",
      ),
      renderFinanceKpi(
        "fa-clock",
        "Pagamentos pendentes",
        formatNumber(resumo.pagamentos_pendentes),
        "blue",
      ),
      renderFinanceKpi(
        "fa-circle-xmark",
        "Pagamentos rejeitados",
        formatNumber(resumo.pagamentos_rejeitados),
        "red",
      ),
      renderFinanceKpi(
        "fa-chart-line",
        "Valor bruto processado",
        formatCurrency(resumo.valor_bruto_processado),
        "navy",
      ),
      renderFinanceKpi(
        "fa-house-circle-check",
        "Previsto para proprietários",
        formatCurrency(resumo.valor_previsto_proprietarios),
        "gray",
      ),
      renderFinanceKpi(
        "fa-rotate-left",
        "Reembolsos e chargebacks",
        formatCurrency(Number(resumo.reembolsos || 0) + Number(resumo.chargebacks || 0)),
        "red",
      ),
      renderFinanceKpi(
        "fa-triangle-exclamation",
        "Contratos com inadimplência",
        formatNumber(resumo.contratos_inadimplentes),
        "red",
      ),
    ].join("");
  }

  renderFinanceBars(
    "adminFinanceStatusChart",
    resumo.por_status,
    (row) => row.status || "Sem status",
    (row) => row.valor,
    "Nenhuma transação encontrada para os filtros selecionados.",
  );
  renderFinanceBars(
    "adminFinanceMonthlyChart",
    resumo.por_mes,
    (row) => row.mes || "-",
    (row) => row.comissao,
    "Nenhuma comissão registrada no período.",
  );
}

function openModal(title, bodyHtml, footerHtml = "") {
  modalBox.className = "modal";
  modalBox.innerHTML = `
    <div class="modal-head">
      <h3>${escapeHtml(title)}</h3>
      <button class="modal-close" data-close-modal>
        <i class="fa-solid fa-xmark"></i>
      </button>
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

modalOverlay.addEventListener("click", (event) => {
  if (event.target === modalOverlay) {
    closeModal();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeModal();
  }
});

function buildDetailGrid(items) {
  return `
    <div class="detail-grid">
      ${items
        .map(
          (item) => `
            <div class="detail-item">
              <span>${escapeHtml(item.label)}</span>
              <strong>${item.value}</strong>
            </div>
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
    submitButton.disabled = true;

    try {
      await submitHandler(new FormData(form));
    } finally {
      submitButton.disabled = false;
    }
  });
}

function renderUsers(rows = state.usuarios) {
  const table = document.getElementById("tableUsuarios");
  renderTextTable(
    table,
    [
      {
        label: "Foto",
        render: (user) => renderUserPhotoName(user),
      },
      { label: "E-mail", render: (user) => escapeHtml(user.email) },
      { label: "Telefone", render: (user) => escapeHtml(user.telefone || "-") },
      { label: "CPF", render: (user) => escapeHtml(user.cpf || "-") },
      { label: "Perfil", render: (user) => getPerfilBadge(user.perfil) },
      {
        label: "Ações",
        render: (user) => `
          <div class="row-actions">
            <button class="view" data-user-view="${user.id}"><i class="fa-solid fa-eye"></i></button>
            <button class="edit" data-user-edit="${user.id}"><i class="fa-solid fa-pen"></i></button>
            <button class="del" data-user-delete="${user.id}"><i class="fa-solid fa-trash"></i></button>
          </div>
        `,
      },
    ],
    rows,
    "Nenhum dado disponível.",
  );

  updateTableFoot("page-usuarios", rows.length, state.usuarios.length, "usuários");

  renderMiniList(
    document.getElementById("listUsuariosDash"),
    state.usuarios.slice(0, 5),
    (user) => `
      <div class="mini-item">
        <div class="info">
          <strong>${escapeHtml(user.nome)}</strong>
          <span>${escapeHtml(user.email)}</span>
        </div>
        ${getPerfilBadge(user.perfil)}
      </div>
    `,
    "Nenhum dado disponível.",
  );

  table.querySelectorAll("[data-user-view]").forEach((button) => {
    button.addEventListener("click", () =>
      openUserDetails(button.dataset.userView),
    );
  });
  table.querySelectorAll("[data-user-edit]").forEach((button) => {
    button.addEventListener("click", () =>
      openUserForm(button.dataset.userEdit),
    );
  });
  table.querySelectorAll("[data-user-delete]").forEach((button) => {
    button.addEventListener("click", () =>
      confirmDeleteUser(button.dataset.userDelete),
    );
  });
}

function renderAdminUsers() {
  const table = document.getElementById("tableAdmins");
  const admins = state.usuarios.filter((user) =>
    String(user.perfil || "").toLowerCase() === "admin",
  );

  renderTextTable(
    table,
    [
      {
        label: "Foto",
        render: (user) => renderUserPhotoName(user),
      },
      { label: "E-mail", render: (user) => escapeHtml(user.email) },
      { label: "Telefone", render: (user) => escapeHtml(user.telefone || "-") },
      { label: "Perfil", render: (user) => getPerfilBadge(user.perfil) },
      {
        label: "Ações",
        render: (user) => `
          <div class="row-actions">
            <button class="view" data-admin-user-view="${user.id}" aria-label="Ver administrador"><i class="fa-solid fa-eye"></i></button>
            <button class="edit" data-admin-user-edit="${user.id}" aria-label="Editar administrador"><i class="fa-solid fa-pen"></i></button>
            <button class="del" data-admin-user-delete="${user.id}" aria-label="Excluir administrador"><i class="fa-solid fa-trash"></i></button>
          </div>
        `,
      },
    ],
    admins,
    "Nenhum administrador cadastrado.",
  );

  table?.querySelectorAll("[data-admin-user-view]").forEach((button) => {
    button.addEventListener("click", () =>
      openUserDetails(button.dataset.adminUserView),
    );
  });
  table?.querySelectorAll("[data-admin-user-edit]").forEach((button) => {
    button.addEventListener("click", () =>
      openUserForm(button.dataset.adminUserEdit),
    );
  });
  table?.querySelectorAll("[data-admin-user-delete]").forEach((button) => {
    button.addEventListener("click", () =>
      confirmDeleteUser(button.dataset.adminUserDelete),
    );
  });
}

async function openUserDetails(id) {
  try {
    const user = await apiRequest(`/usuarios/${id}`);
    openModal(
      user.nome,
      buildDetailGrid([
        { label: "ID", value: escapeHtml(user.id) },
        { label: "E-mail", value: escapeHtml(user.email) },
        { label: "Telefone", value: escapeHtml(user.telefone || "-") },
        { label: "CPF", value: escapeHtml(user.cpf || "-") },
        { label: "Perfil", value: escapeHtml(user.perfil || "-") },
      ]),
      `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
    );
    modalBox
      .querySelector("[data-close-modal]")
      ?.addEventListener("click", closeModal);
  } catch (error) {
    showToast("error", "Usuário", error.message);
  }
}

function openUserForm(id = null) {
  const user = id
    ?state.usuarios.find((item) => String(item.id) === String(id))
    : null;
  const title = user ?"Editar usuário" : "Cadastrar usuário";

  openModal(
    title,
    `
      <form id="userForm">
        <div class="field-row">
          <div class="field">
            <label>Nome</label>
            <input name="nome" value="${escapeHtml(user?.nome || "")}" required />
          </div>
          <div class="field">
            <label>E-mail</label>
            <input name="email" type="email" value="${escapeHtml(user?.email || "")}" required />
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label>Telefone</label>
            <input name="telefone" value="${escapeHtml(user?.telefone || "")}" />
          </div>
          <div class="field">
            <label>CPF</label>
            <input name="cpf" value="${escapeHtml(user?.cpf || "")}" />
          </div>
        </div>
        ${
          user
            ?""
            : `
              <div class="field-row">
                <div class="field">
                  <label>Senha</label>
                  <input name="senha" type="password" required />
                </div>
              </div>
            `
        }
        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">${user ?"Salvar" : "Cadastrar"}</button>
        </div>
      </form>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);

  bindModalForm(async (formData) => {
    const payload = {
      nome: formData.get("nome"),
      email: formData.get("email"),
      telefone: formData.get("telefone"),
      cpf: formData.get("cpf"),
    };

    if (user) {
      await apiRequest(`/usuarios/${user.id}`, {
        method: "PUT",
        body: JSON.stringify({
          ...payload,
          perfil: user.perfil,
        }),
      });
      showToast("success", "Usuário atualizado", "As alterações foram salvas.");
    } else {
      await apiRequest("/usuarios/cadastro", {
        method: "POST",
        body: JSON.stringify({
          ...payload,
          senha: formData.get("senha"),
          perfil: "locatario",
          locatario: true,
          aceitou_termos: true,
          aceitou_marketing: false,
        }),
      });
      showToast(
        "success",
        "Locatário cadastrado",
        "O cadastro foi realizado com sucesso.",
      );
    }

    closeModal();
    await refreshAllData();
  });
}

function getAdminPromotionErrorMessage(error) {
  if (error.status === 401) return "Senha de confirmação incorreta.";
  if (error.status === 409) {
    return "Este usuário já possui acesso administrativo.";
  }
  if (error.status === 429) {
    return error.message || "Muitas tentativas. Aguarde alguns instantes.";
  }
  if ([400, 403, 404].includes(error.status)) {
    return error.message || "Não foi possível concluir a promoção.";
  }

  return "Não foi possível concluir a promoção. Tente novamente.";
}

function renderAdminPromotionUser(user, selectedUserId) {
  const selected = String(user.id) === String(selectedUserId);

  return `
    <button
      type="button"
      class="admin-promotion-user${selected ? " active" : ""}"
      data-admin-promotion-user="${escapeHtml(user.id)}"
      aria-pressed="${selected ? "true" : "false"}"
    >
      ${renderUserPhotoName(user, user.email || `#${user.id}`)}
      <span class="admin-promotion-phone">${escapeHtml(user.telefone || "-")}</span>
    </button>
  `;
}

function openAdminInviteModal() {
  let usuarios = [];
  let selectedUser = null;
  let paginaAtual = 1;
  let totalPaginas = 1;
  let searchTimer = null;

  openModal(
    "Promover usuário a administrador",
    `
      <form id="adminPromotionForm" class="admin-promotion-form">
        <p class="admin-promotion-description">
          Selecione um usuário e confirme sua senha para conceder acesso administrativo.
        </p>

        <div class="field">
          <label>Busca de usuário</label>
          <input
            id="adminPromotionSearch"
            type="search"
            placeholder="Nome, e-mail ou telefone"
            autocomplete="off"
          />
        </div>

        <div class="admin-promotion-section">
          <label>Lista de usuários encontrados</label>
          <div id="adminPromotionResults" class="admin-promotion-results"></div>
          <button
            type="button"
            class="btn btn-outline btn-sm admin-promotion-more"
            id="adminPromotionLoadMore"
            hidden
          >
            Carregar mais
          </button>
        </div>

        <div class="admin-promotion-section">
          <label>Usuário selecionado</label>
          <div id="adminPromotionSelected" class="admin-promotion-selected empty">
            Nenhum usuário selecionado.
          </div>
        </div>

        <div id="adminPromotionConfirmation" class="admin-promotion-confirmation" hidden></div>

        <div class="field">
          <label>Senha do administrador atual</label>
          <input
            id="adminPromotionPassword"
            name="senha_confirmacao"
            type="password"
            autocomplete="current-password"
            required
          />
        </div>

        <p id="adminPromotionFeedback" class="admin-promotion-feedback" hidden></p>

        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary" id="adminPromotionSubmit" disabled>
            Confirmar promoção
          </button>
        </div>
      </form>
    `,
  );

  modalBox.classList.add("modal-admin-promotion");

  const form = modalBox.querySelector("#adminPromotionForm");
  const searchInput = modalBox.querySelector("#adminPromotionSearch");
  const passwordInput = modalBox.querySelector("#adminPromotionPassword");
  const submitButton = modalBox.querySelector("#adminPromotionSubmit");
  const resultsBox = modalBox.querySelector("#adminPromotionResults");
  const selectedBox = modalBox.querySelector("#adminPromotionSelected");
  const confirmationBox = modalBox.querySelector("#adminPromotionConfirmation");
  const feedback = modalBox.querySelector("#adminPromotionFeedback");
  const loadMoreButton = modalBox.querySelector("#adminPromotionLoadMore");

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);

  function setFeedback(message = "", type = "error") {
    feedback.hidden = !message;
    feedback.textContent = message;
    feedback.className = `admin-promotion-feedback ${type}`;
  }

  function updateSubmitState() {
    submitButton.disabled =
      !selectedUser || !String(passwordInput.value || "").trim();
  }

  function renderSelectedUser() {
    if (!selectedUser) {
      selectedBox.className = "admin-promotion-selected empty";
      selectedBox.textContent = "Nenhum usuário selecionado.";
      confirmationBox.hidden = true;
      confirmationBox.innerHTML = "";
      updateSubmitState();
      return;
    }

    selectedBox.className = "admin-promotion-selected";
    selectedBox.innerHTML = renderUserPhotoName(
      selectedUser,
      selectedUser.email || `#${selectedUser.id}`,
    );
    confirmationBox.hidden = false;
    confirmationBox.innerHTML = `
      <strong>Você está prestes a conceder acesso administrativo a:</strong>
      <span>Nome: ${escapeHtml(selectedUser.nome || "-")}</span>
      <span>E-mail: ${escapeHtml(selectedUser.email || "-")}</span>
      <p>Essa pessoa poderá acessar áreas restritas e executar ações administrativas.</p>
    `;
    updateSubmitState();
  }

  function bindUserSelection() {
    resultsBox
      .querySelectorAll("[data-admin-promotion-user]")
      .forEach((button) => {
        button.addEventListener("click", () => {
          selectedUser = usuarios.find(
            (user) => String(user.id) === String(button.dataset.adminPromotionUser),
          );
          setFeedback("");
          renderUsersList();
          renderSelectedUser();
        });
      });
  }

  function renderUsersList() {
    if (!usuarios.length) {
      resultsBox.innerHTML =
        '<p class="finance-note">Nenhum usuário encontrado.</p>';
      loadMoreButton.hidden = true;
      return;
    }

    resultsBox.innerHTML = usuarios
      .map((user) => renderAdminPromotionUser(user, selectedUser?.id))
      .join("");
    loadMoreButton.hidden = paginaAtual >= totalPaginas;
    bindUserSelection();
  }

  async function loadUsers({ pagina = 1, append = false } = {}) {
    if (!append) {
      resultsBox.innerHTML =
        '<p class="finance-note">Carregando usuários...</p>';
    }

    const params = new URLSearchParams({
      pagina: String(pagina),
      limite: "10",
    });
    const busca = String(searchInput.value || "").trim();

    if (busca) {
      params.set("busca", busca);
    }

    try {
      const response = await apiRequest(
        `/admin/usuarios-disponiveis-para-admin?${params.toString()}`,
      );
      const novosUsuarios = Array.isArray(response?.usuarios)
        ? response.usuarios
        : [];
      usuarios = append ? [...usuarios, ...novosUsuarios] : novosUsuarios;
      paginaAtual = Number(response?.paginacao?.pagina || pagina);
      totalPaginas = Number(response?.paginacao?.total_paginas || 1);
      renderUsersList();
    } catch (error) {
      usuarios = append ? usuarios : [];
      resultsBox.innerHTML =
        '<p class="finance-note">Não foi possível carregar os usuários.</p>';
      loadMoreButton.hidden = true;
      setFeedback(error.message || "Não foi possível carregar os usuários.");
    }
  }

  searchInput.addEventListener("input", () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      paginaAtual = 1;
      selectedUser = null;
      renderSelectedUser();
      loadUsers({ pagina: 1 });
    }, 300);
  });

  passwordInput.addEventListener("input", updateSubmitState);
  loadMoreButton.addEventListener("click", () => {
    loadUsers({ pagina: paginaAtual + 1, append: true });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!selectedUser) {
      setFeedback("Selecione um usuário para promover.");
      passwordInput.value = "";
      updateSubmitState();
      return;
    }

    const senha = String(passwordInput.value || "");

    if (!senha) {
      setFeedback("Informe sua senha para confirmar.");
      updateSubmitState();
      return;
    }

    const originalText = submitButton.textContent;
    submitButton.disabled = true;
    submitButton.textContent = "Confirmando...";
    setFeedback("");

    try {
      await apiRequest(
        `/admin/usuarios/${selectedUser.id}/promover-administrador`,
        {
          method: "POST",
          preserveSessionOn401: true,
          body: JSON.stringify({ senha_confirmacao: senha }),
        },
      );

      closeModal();
      showToast(
        "success",
        "Usuário promovido",
        "Usuário promovido com sucesso. É necessário entrar novamente para atualizar as permissões.",
      );
      await refreshAllData();
    } catch (error) {
      const message = getAdminPromotionErrorMessage(error);
      setFeedback(message);
      showToast("error", "Promoção", message);
    } finally {
      passwordInput.value = "";
      submitButton.textContent = originalText;
      updateSubmitState();
    }
  });

  renderSelectedUser();
  loadUsers();
}

function confirmDeleteUser(id) {
  const user = state.usuarios.find((item) => String(item.id) === String(id));

  openModal(
    "Excluir usuário",
    `<p>Tem certeza de que deseja excluir <strong>${escapeHtml(user?.nome || `#${id}`)}</strong>?</p>`,
    `
      <button class="btn btn-outline" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="confirmDeleteUser" style="background: var(--danger);">Excluir</button>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  modalBox
    .querySelector("#confirmDeleteUser")
    ?.addEventListener("click", async () => {
      try {
        await apiRequest(`/usuarios/${id}`, { method: "DELETE" });
        closeModal();
        showToast(
          "success",
          "Usuário excluído",
          "Registro removido com sucesso.",
        );
        await refreshAllData();
      } catch (error) {
        showToast("error", "Usuário", error.message);
      }
    });
}

function renderProprietarios() {
  const table = document.getElementById("tableProprietarios");

  renderTextTable(
    table,
    [
      {
        label: "Foto",
        render: (owner) => renderUserPhotoName(owner, `#${owner.id}`),
      },
      { label: "E-mail", render: (owner) => escapeHtml(owner.email) },
      {
        label: "Imóveis",
        render: (owner) => escapeHtml(getQuantidadeImoveis(owner)),
      },
      {
        label: "Avaliação",
        render: (owner) => escapeHtml(owner.avaliacao ?? "-"),
      },
      {
        label: "Status",
        render: (owner) => getImovelStatusBadge(owner.status),
      },
      {
        label: "Ações",
        render: (owner) => `
          <div class="row-actions">
            <button class="view" data-owner-view="${owner.id}"><i class="fa-solid fa-eye"></i></button>
            <button class="edit" data-owner-edit="${owner.id}"><i class="fa-solid fa-pen"></i></button>
            <button class="del" data-owner-delete="${owner.id}"><i class="fa-solid fa-trash"></i></button>
          </div>
        `,
      },
    ],
    state.proprietarios,
    "Nenhum dado disponível.",
  );

  renderStatRow("page-proprietarios", [
    state.proprietarios.filter(
      (item) => String(item.status || "").toLowerCase() === "ativo",
    ).length,
    state.proprietarios.reduce(
      (total, item) => total + getQuantidadeImoveis(item),
      0,
    ),
    state.proprietarios.length
      ?formatNumber(
          state.proprietarios.reduce(
            (total, item) => total + Number(item.avaliacao || 0),
            0,
          ) / state.proprietarios.length,
          1,
        )
      : "0,0",
    state.proprietarios.filter(
      (item) => String(item.status || "").toLowerCase() !== "ativo",
    ).length,
  ]);

  table.querySelectorAll("[data-owner-view]").forEach((button) => {
    button.addEventListener("click", () =>
      openOwnerDetails(button.dataset.ownerView),
    );
  });
  table.querySelectorAll("[data-owner-edit]").forEach((button) => {
    button.addEventListener("click", () =>
      openOwnerForm(button.dataset.ownerEdit),
    );
  });
  table.querySelectorAll("[data-owner-delete]").forEach((button) => {
    button.addEventListener("click", () =>
      confirmDeleteOwner(button.dataset.ownerDelete),
    );
  });
}

function formatOwnerPropertyAddress(imovel) {
  return [
    imovel.endereco,
    imovel.numero,
    imovel.complemento,
    imovel.bairro,
    imovel.cidade,
    imovel.estado,
  ]
    .filter(Boolean)
    .join(", ");
}

function renderOwnerPropertyImage(imovel) {
  const imageUrl = normalizeUploadUrl(imovel.imagem_principal_url);

  if (imageUrl) {
    return `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(imovel.titulo || "Imóvel")}">`;
  }

  return `
    <div class="owner-property-placeholder" aria-label="Imóvel sem imagem">
      <i class="fa-solid fa-image"></i>
    </div>
  `;
}

function renderOwnerPropertiesList(imoveis) {
  if (!imoveis.length) {
    return `
      <div class="owner-properties-state">
        Este proprietário ainda não possui imóveis cadastrados.
      </div>
    `;
  }

  return `
    <div class="owner-properties-list">
      ${imoveis
        .map(
          (imovel) => `
            <article class="owner-property-item">
              ${renderOwnerPropertyImage(imovel)}
              <div class="owner-property-info">
                <div class="owner-property-head">
                  <div class="cell-title">
                    <strong>${escapeHtml(imovel.titulo || `Imóvel #${imovel.id}`)}</strong>
                    <span>#${escapeHtml(imovel.id)} · ${escapeHtml(formatDate(imovel.criado_em))}</span>
                  </div>
                  ${getImovelStatusBadge(imovel.status)}
                </div>
                <p>${escapeHtml(formatOwnerPropertyAddress(imovel) || "Endereço não informado")}</p>
                <div class="owner-property-meta">
                  <span>${escapeHtml(imovel.tipo || "-")}</span>
                  <strong>${escapeHtml(formatCurrency(imovel.valor))}</strong>
                </div>
              </div>
              <div class="row-actions">
                <button class="view" data-owner-property-view="${imovel.id}" aria-label="Ver imóvel"><i class="fa-solid fa-eye"></i></button>
                <button class="edit" data-owner-property-edit="${imovel.id}" aria-label="Editar imóvel"><i class="fa-solid fa-pen"></i></button>
                <button class="del" data-owner-property-delete="${imovel.id}" aria-label="Excluir imóvel"><i class="fa-solid fa-trash"></i></button>
              </div>
            </article>
          `,
        )
        .join("")}
    </div>
  `;
}

function bindOwnerPropertyActions() {
  modalBox.querySelectorAll("[data-owner-property-view]").forEach((button) => {
    button.addEventListener("click", () =>
      openImovelDetails(button.dataset.ownerPropertyView),
    );
  });
  modalBox.querySelectorAll("[data-owner-property-edit]").forEach((button) => {
    button.addEventListener("click", () =>
      openImovelForm(button.dataset.ownerPropertyEdit),
    );
  });
  modalBox.querySelectorAll("[data-owner-property-delete]").forEach((button) => {
    button.addEventListener("click", () =>
      confirmDeleteImovel(button.dataset.ownerPropertyDelete),
    );
  });
}

async function openOwnerDetails(id) {
  const ownerResumo = state.proprietarios.find(
    (item) => String(item.id) === String(id),
  );

  openModal(
    ownerResumo?.nome || "Imóveis do proprietário",
    `<div class="owner-properties-state">Carregando imóveis...</div>`,
    `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
  );
  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);

  try {
    const [owner, imoveis] = await Promise.all([
      apiRequest(`/proprietarios/${id}`),
      apiRequest(`/proprietarios/${id}/imoveis`),
    ]);

    openModal(
      owner.nome,
      `
        ${buildDetailGrid([
          { label: "ID", value: escapeHtml(owner.id) },
          { label: "Usuário ID", value: escapeHtml(owner.usuario_id) },
          { label: "E-mail", value: escapeHtml(owner.email) },
          { label: "Telefone", value: escapeHtml(owner.telefone || "-") },
          { label: "CPF", value: escapeHtml(owner.cpf || "-") },
          {
            label: "Quantidade de imóveis",
            value: escapeHtml(getQuantidadeImoveis(owner)),
          },
          { label: "Avaliação", value: escapeHtml(owner.avaliacao ?? "-") },
          { label: "Status", value: escapeHtml(owner.status || "-") },
          {
            label: "Criado em",
            value: escapeHtml(formatDateTime(owner.criado_em)),
          },
        ])}
        <div class="owner-properties">
          <h4>Imóveis deste proprietário</h4>
          ${renderOwnerPropertiesList(imoveis)}
        </div>
      `,
      `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
    );
    modalBox
      .querySelector("[data-close-modal]")
      ?.addEventListener("click", closeModal);
    bindOwnerPropertyActions();
  } catch (error) {
    openModal(
      ownerResumo?.nome || "Imóveis do proprietário",
      `<div class="owner-properties-state owner-properties-state--error">Não foi possível carregar os imóveis deste proprietário.</div>`,
      `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
    );
    modalBox
      .querySelector("[data-close-modal]")
      ?.addEventListener("click", closeModal);
    showToast("error", "Proprietário", error.message);
  }
}

function openOwnerForm(id = null) {
  const owner = id
    ?state.proprietarios.find((item) => String(item.id) === String(id))
    : null;
  const title = owner ?"Editar proprietário" : "Cadastrar proprietário";

  openModal(
    title,
    `
      <form id="ownerForm">
        <div class="field-row">
          <div class="field"><label>Nome</label><input name="nome" value="${escapeHtml(owner?.nome || "")}" required /></div>
          <div class="field"><label>E-mail</label><input name="email" type="email" value="${escapeHtml(owner?.email || "")}" required /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Telefone</label><input name="telefone" value="${escapeHtml(owner?.telefone || "")}" /></div>
          <div class="field"><label>CPF</label><input name="cpf" value="${escapeHtml(owner?.cpf || "")}" /></div>
        </div>
        ${
          owner
            ?`
              <div class="field-row">
                <div class="field"><label>Quantidade de imóveis</label><input type="number" value="${escapeHtml(getQuantidadeImoveis(owner))}" disabled /></div>
                <div class="field"><label>Avaliação</label><input name="avaliacao" type="number" step="0.1" value="${escapeHtml(owner?.avaliacao ?? 0)}" /></div>
              </div>
              <div class="field-row">
                <div class="field"><label>Status</label><input name="status" value="${escapeHtml(owner?.status || "")}" /></div>
              </div>
            `
            : `
              <div class="field-row">
                <div class="field">
                  <label>Senha</label>
                  <input name="senha" type="password" required />
                </div>
              </div>
            `
        }
        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">${owner ?"Salvar" : "Cadastrar"}</button>
        </div>
      </form>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  bindModalForm(async (formData) => {
    if (owner) {
      await apiRequest(`/proprietarios/${owner.id}`, {
        method: "PUT",
        body: JSON.stringify({
          nome: formData.get("nome"),
          email: formData.get("email"),
          telefone: formData.get("telefone"),
          cpf: formData.get("cpf"),
          avaliacao: formData.get("avaliacao"),
          status: formData.get("status"),
        }),
      });
      showToast(
        "success",
        "Proprietário atualizado",
        "Dados salvos com sucesso.",
      );
    } else {
      await apiRequest("/usuarios/cadastro", {
        method: "POST",
        body: JSON.stringify({
          nome: formData.get("nome"),
          email: formData.get("email"),
          telefone: formData.get("telefone"),
          cpf: formData.get("cpf"),
          senha: formData.get("senha"),
          perfil: "proprietario",
          proprietario: true,
          aceitou_termos: true,
          aceitou_marketing: false,
        }),
      });
      showToast(
        "success",
        "Proprietário cadastrado",
        "O cadastro foi realizado com sucesso.",
      );
    }

    closeModal();
    await refreshAllData();
  });
}

function confirmDeleteOwner(id) {
  openModal(
    "Excluir proprietário",
    "<p>Essa ação remove apenas o vínculo de proprietário.</p>",
    `
      <button class="btn btn-outline" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="confirmDeleteOwner" style="background: var(--danger);">Excluir</button>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  modalBox
    .querySelector("#confirmDeleteOwner")
    ?.addEventListener("click", async () => {
      try {
        await apiRequest(`/proprietarios/${id}`, { method: "DELETE" });
        closeModal();
        showToast(
          "success",
          "Proprietário removido",
          "Vínculo excluído com sucesso.",
        );
        await refreshAllData();
      } catch (error) {
        showToast("error", "Proprietário", error.message);
      }
    });
}

function renderLocatarios() {
  const table = document.getElementById("tableLocatarios");

  renderTextTable(
    table,
    [
      {
        label: "Foto",
        render: (tenant) => renderUserPhotoName(tenant, `#${tenant.id}`),
      },
      { label: "E-mail", render: (tenant) => escapeHtml(tenant.email) },
      {
        label: "Telefone",
        render: (tenant) => escapeHtml(tenant.telefone || "-"),
      },
      { label: "CPF", render: (tenant) => escapeHtml(tenant.cpf || "-") },
      {
        label: "Status",
        render: (tenant) => getImovelStatusBadge(tenant.status),
      },
      {
        label: "Ações",
        render: (tenant) => `
          <div class="row-actions">
            <button class="view" data-tenant-view="${tenant.id}"><i class="fa-solid fa-eye"></i></button>
            <button class="edit" data-tenant-edit="${tenant.id}"><i class="fa-solid fa-pen"></i></button>
            <button class="del" data-tenant-delete="${tenant.id}"><i class="fa-solid fa-trash"></i></button>
          </div>
        `,
      },
    ],
    state.locatarios,
    "Nenhum dado disponível.",
  );

  renderStatRow("page-locatarios", [
    state.locatarios.length,
    state.contratos.filter(
      (item) => String(item.status || "").toLowerCase() === "ativo",
    ).length,
    state.visitas.filter(
      (item) => String(item.status || "").toUpperCase() === "PENDENTE",
    ).length,
    countVisitasByStatus("AGUARDANDO_PAGAMENTO"),
  ]);

  table.querySelectorAll("[data-tenant-view]").forEach((button) => {
    button.addEventListener("click", () =>
      openTenantDetails(button.dataset.tenantView),
    );
  });
  table.querySelectorAll("[data-tenant-edit]").forEach((button) => {
    button.addEventListener("click", () =>
      openTenantForm(button.dataset.tenantEdit),
    );
  });
  table.querySelectorAll("[data-tenant-delete]").forEach((button) => {
    button.addEventListener("click", () =>
      confirmDeleteTenant(button.dataset.tenantDelete),
    );
  });
}

async function openTenantDetails(id) {
  try {
    const tenant = await apiRequest(`/locatarios/${id}`);
    openModal(
      tenant.nome,
      buildDetailGrid([
        { label: "ID", value: escapeHtml(tenant.id) },
        { label: "E-mail", value: escapeHtml(tenant.email) },
        { label: "Telefone", value: escapeHtml(tenant.telefone || "-") },
        { label: "CPF", value: escapeHtml(tenant.cpf || "-") },
        { label: "Status", value: escapeHtml(tenant.status || "-") },
      ]),
      `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
    );
    modalBox
      .querySelector("[data-close-modal]")
      ?.addEventListener("click", closeModal);
  } catch (error) {
    showToast("error", "Locatário", error.message);
  }
}

function openTenantForm(id = null) {
  const tenant = id
    ?state.locatarios.find((item) => String(item.id) === String(id))
    : null;
  const title = tenant ?"Editar locatário" : "Cadastrar locatário";

  openModal(
    title,
    `
      <form id="tenantForm">
        <div class="field-row">
          <div class="field"><label>Nome</label><input name="nome" value="${escapeHtml(tenant?.nome || "")}" required /></div>
          <div class="field"><label>E-mail</label><input name="email" type="email" value="${escapeHtml(tenant?.email || "")}" required /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Telefone</label><input name="telefone" value="${escapeHtml(tenant?.telefone || "")}" /></div>
          <div class="field"><label>CPF</label><input name="cpf" value="${escapeHtml(tenant?.cpf || "")}" /></div>
        </div>
        ${
          tenant
            ?""
            : `
              <div class="field-row">
                <div class="field">
                  <label>Senha</label>
                  <input name="senha" type="password" required />
                </div>
              </div>
            `
        }
        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">${tenant ?"Salvar" : "Cadastrar"}</button>
        </div>
      </form>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  bindModalForm(async (formData) => {
    if (tenant) {
      await apiRequest(`/locatarios/${tenant.id}`, {
        method: "PUT",
        body: JSON.stringify({
          nome: formData.get("nome"),
          email: formData.get("email"),
          telefone: formData.get("telefone"),
          cpf: formData.get("cpf"),
        }),
      });
      showToast("success", "Locatário atualizado", "Dados salvos com sucesso.");
    } else {
      await apiRequest("/usuarios/cadastro", {
        method: "POST",
        body: JSON.stringify({
          nome: formData.get("nome"),
          email: formData.get("email"),
          telefone: formData.get("telefone"),
          cpf: formData.get("cpf"),
          senha: formData.get("senha"),
          perfil: "locatario",
          locatario: true,
          aceitou_termos: true,
          aceitou_marketing: false,
        }),
      });
      showToast(
        "success",
        "Locatário cadastrado",
        "O cadastro foi realizado com sucesso.",
      );
    }

    closeModal();
    await refreshAllData();
  });
}

function confirmDeleteTenant(id) {
  openModal(
    "Excluir locatário",
    "<p>Tem certeza de que deseja excluir este locatário?</p>",
    `
      <button class="btn btn-outline" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="confirmDeleteTenant" style="background: var(--danger);">Excluir</button>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  modalBox
    .querySelector("#confirmDeleteTenant")
    ?.addEventListener("click", async () => {
      try {
        await apiRequest(`/locatarios/${id}`, { method: "DELETE" });
        closeModal();
        showToast(
          "success",
          "Locatário removido",
          "Registro excluído com sucesso.",
        );
        await refreshAllData();
      } catch (error) {
        showToast("error", "Locatário", error.message);
      }
    });
}

function renderImoveis(list = state.imoveis) {
  const tableIds = ["tableImoveisDash", "tableImoveisFull"];

  tableIds.forEach((tableId, index) => {
    const table = document.getElementById(tableId);
    const rows = index === 0 ?list.slice(0, 6) : list;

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
                <span>#${item.id} · ${escapeHtml(item.finalidade || "-")}</span>
              </div>
            </div>
          `,
        },
        { label: "Cidade", render: (item) => escapeHtml(item.cidade || "-") },
        { label: "Valor", render: (item) => formatCurrency(item.valor) },
        {
          label: "Tipo",
          render: (item) => escapeHtml(item.tipo || "Nenhum dado disponível"),
        },
        {
          label: "Status",
          render: (item) => getImovelStatusBadge(item.status),
        },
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

    table.querySelectorAll("[data-imovel-view]").forEach((button) => {
      button.addEventListener("click", () =>
        openImovelDetails(button.dataset.imovelView),
      );
    });
    table.querySelectorAll("[data-imovel-edit]").forEach((button) => {
      button.addEventListener("click", () =>
        openImovelForm(button.dataset.imovelEdit),
      );
    });
    table.querySelectorAll("[data-imovel-delete]").forEach((button) => {
      button.addEventListener("click", () =>
        confirmDeleteImovel(button.dataset.imovelDelete),
      );
    });
  });

  updateTableFoot("page-imoveis", list.length, state.imoveis.length, "imóveis");
}

async function openImovelDetails(id) {
  try {
    const imovel = await apiRequest(`/imoveis/${id}`);
    const imagens = await apiRequest(`/imoveis/${id}/imagens`).catch(() => []);
    const principal =
      imagens.find((item) => Boolean(item.principal)) || imagens[0];
    const principalUrl = principal
      ?normalizeUploadUrl(
          principal.url ||
            principal.arquivo_url ||
            `/uploads/imoveis/${id}/${principal.arquivo}`,
        )
      : null;

    openModal(
      imovel.titulo || `Imóvel #${id}`,
      `
        ${
          principalUrl
            ?`<img class="modal-property-img" src="${escapeHtml(principalUrl)}" alt="${escapeHtml(imovel.titulo || "Imóvel")}">`
            : ""
        }
        ${buildDetailGrid([
          { label: "ID", value: escapeHtml(imovel.id) },
          { label: "Finalidade", value: escapeHtml(imovel.finalidade || "-") },
          { label: "Tipo", value: escapeHtml(imovel.tipo || "-") },
          { label: "Valor", value: escapeHtml(formatCurrency(imovel.valor)) },
          {
            label: "Condomínio",
            value: escapeHtml(formatCurrency(imovel.condominio || 0)),
          },
          {
            label: "IPTU",
            value: escapeHtml(formatCurrency(imovel.iptu || 0)),
          },
          { label: "Área", value: escapeHtml(imovel.area || "-") },
          { label: "Quartos", value: escapeHtml(imovel.quartos || "-") },
          { label: "Banheiros", value: escapeHtml(imovel.banheiros || "-") },
          { label: "Vagas", value: escapeHtml(imovel.vagas || "-") },
          { label: "Mobiliado", value: escapeHtml(imovel.mobiliado || "-") },
          { label: "Aceita pet", value: escapeHtml(imovel.aceita_pet || "-") },
          { label: "Status", value: escapeHtml(imovel.status || "-") },
          {
            label: "Endereço",
            value: escapeHtml(
              [
                imovel.endereco,
                imovel.numero,
                imovel.complemento,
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
      `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
    );
    modalBox
      .querySelector("[data-close-modal]")
      ?.addEventListener("click", closeModal);
  } catch (error) {
    showToast("error", "Imóvel", error.message);
  }
}

function openImovelForm(id = null) {
  const imovel = id
    ?state.imoveis.find((item) => String(item.id) === String(id))
    : null;
  const title = imovel ?"Editar imóvel" : "Cadastrar imóvel";

  openModal(
    title,
    `
      <form id="imovelForm">
        <div class="field-row">
          <div class="field"><label>Título</label><input name="titulo" value="${escapeHtml(imovel?.titulo || "")}" required /></div>
          <div class="field"><label>Finalidade</label><input name="finalidade" value="${escapeHtml(imovel?.finalidade || "")}" required /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Tipo</label><input name="tipo" value="${escapeHtml(imovel?.tipo || "")}" required /></div>
          <div class="field"><label>Status</label><input name="status" value="${escapeHtml(imovel?.status || "")}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Valor</label><input name="valor" type="number" step="0.01" value="${escapeHtml(imovel?.valor || "")}" /></div>
          <div class="field"><label>Área</label><input name="area" value="${escapeHtml(imovel?.area || "")}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Quartos</label><input name="quartos" type="number" value="${escapeHtml(imovel?.quartos || "")}" /></div>
          <div class="field"><label>Banheiros</label><input name="banheiros" type="number" value="${escapeHtml(imovel?.banheiros || "")}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Vagas</label><input name="vagas" type="number" value="${escapeHtml(imovel?.vagas || "")}" /></div>
          <div class="field"><label>Mobiliado</label><input name="mobiliado" value="${escapeHtml(imovel?.mobiliado || "")}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Aceita pet</label><input name="aceita_pet" value="${escapeHtml(imovel?.aceita_pet || "")}" /></div>
          <div class="field"><label>CEP</label><input name="cep" value="${escapeHtml(imovel?.cep || "")}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Condomínio</label><input name="condominio" type="number" step="0.01" value="${escapeHtml(imovel?.condominio || "")}" /></div>
          <div class="field"><label>IPTU</label><input name="iptu" type="number" step="0.01" value="${escapeHtml(imovel?.iptu || "")}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Endereço</label><input name="endereco" value="${escapeHtml(imovel?.endereco || "")}" /></div>
          <div class="field"><label>Número</label><input name="numero" value="${escapeHtml(imovel?.numero || "")}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Complemento</label><input name="complemento" value="${escapeHtml(imovel?.complemento || "")}" /></div>
          <div class="field"><label>Bairro</label><input name="bairro" value="${escapeHtml(imovel?.bairro || "")}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Cidade</label><input name="cidade" value="${escapeHtml(imovel?.cidade || "")}" /></div>
          <div class="field"><label>Estado</label><input name="estado" value="${escapeHtml(imovel?.estado || "")}" /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Descrição</label><input name="descricao" value="${escapeHtml(imovel?.descricao || "")}" /></div>
        </div>
        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">${imovel ?"Salvar" : "Cadastrar"}</button>
        </div>
      </form>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  bindModalForm(async (formData) => {
    const payload = Object.fromEntries(formData.entries());
    const method = imovel ?"PUT" : "POST";
    const endpoint = imovel ?`/imoveis/${imovel.id}` : "/imoveis";

    await apiRequest(endpoint, {
      method,
      body: JSON.stringify(payload),
    });

    closeModal();
    showToast(
      "success",
      imovel ?"Imóvel atualizado" : "Imóvel cadastrado",
      "Operação concluída com sucesso.",
    );
    await refreshAllData();
  });
}

function confirmDeleteImovel(id) {
  openModal(
    "Excluir imóvel",
    "<p>Tem certeza de que deseja excluir este imóvel?</p>",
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
    ?.addEventListener("click", async () => {
      try {
        await apiRequest(`/imoveis/${id}`, { method: "DELETE" });
        closeModal();
        showToast(
          "success",
          "Imóvel excluído",
          "Registro removido com sucesso.",
        );
        await refreshAllData();
      } catch (error) {
        showToast("error", "Imóvel", error.message);
      }
    });
}

function renderContratos(rows = state.contratos) {
  const table = document.getElementById("tableContratos");
  renderTextTable(
    table,
    [
      {
        label: "Contrato",
        render: (item) =>
          `<div class="cell-title"><strong>${escapeHtml(item.codigo || `#${item.id}`)}</strong><span>${escapeHtml(item.imovel || "Nenhum dado disponível")}</span></div>`,
      },
      {
        label: "Proprietário",
        render: (item) => escapeHtml(item.proprietario || "-"),
      },
      {
        label: "Usuário",
        render: (item) => escapeHtml(item.locatario || "-"),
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
            <button class="view" data-contract-view="${item.id}"><i class="fa-solid fa-eye"></i></button>
            <button class="edit" data-contract-edit="${item.id}"><i class="fa-solid fa-pen"></i></button>
            <button class="del" data-contract-delete="${item.id}"><i class="fa-solid fa-trash"></i></button>
          </div>
        `,
      },
    ],
    rows,
    "Nenhum dado disponível.",
  );

  table.querySelectorAll("[data-contract-view]").forEach((button) => {
    button.addEventListener("click", () =>
      openContractDetails(button.dataset.contractView),
    );
  });
  table.querySelectorAll("[data-contract-edit]").forEach((button) => {
    button.addEventListener("click", () =>
      openContractForm(button.dataset.contractEdit),
    );
  });
  table.querySelectorAll("[data-contract-delete]").forEach((button) => {
    button.addEventListener("click", () =>
      confirmDeleteContract(button.dataset.contractDelete),
    );
  });
}

async function openContractDetails(id) {
  try {
    const contract = await apiRequest(`/contratos/${id}`);
    openModal(
      contract.codigo || `Contrato #${id}`,
      buildDetailGrid([
        { label: "ID", value: escapeHtml(contract.id) },
        { label: "Código", value: escapeHtml(contract.codigo || "-") },
        { label: "Imóvel ID", value: escapeHtml(contract.id_imovel || "-") },
        {
          label: "Proprietário ID",
          value: escapeHtml(contract.id_proprietario || "-"),
        },
        {
          label: "Locatário ID",
          value: escapeHtml(contract.id_locatario || "-"),
        },
        {
          label: "Início",
          value: escapeHtml(formatDate(contract.data_inicio)),
        },
        { label: "Fim", value: escapeHtml(formatDate(contract.data_fim)) },
        { label: "Status", value: escapeHtml(contract.status || "-") },
        {
          label: "Arquivo",
          value: escapeHtml(contract.nome_arquivo || "Nenhum arquivo"),
        },
      ]),
      `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
    );
    modalBox
      .querySelector("[data-close-modal]")
      ?.addEventListener("click", closeModal);
  } catch (error) {
    showToast("error", "Contrato", error.message);
  }
}

function openContractForm(id = null) {
  const contract = id
    ?state.contratos.find((item) => String(item.id) === String(id))
    : null;

  openModal(
    contract ?"Editar contrato" : "Cadastrar contrato",
    `
      <form id="contractForm">
        <div class="field-row">
          <div class="field"><label>Código</label><input name="codigo" value="${escapeHtml(contract?.codigo || "")}" /></div>
          <div class="field"><label>ID do imóvel</label><input name="id_imovel" type="number" value="${escapeHtml(contract?.id_imovel || "")}" required /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>ID do proprietário</label><input name="id_proprietario" type="number" value="${escapeHtml(contract?.id_proprietario || "")}" required /></div>
          <div class="field"><label>ID do locatário</label><input name="id_locatario" type="number" value="${escapeHtml(contract?.id_locatario || "")}" required /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Data de início</label><input name="data_inicio" type="date" value="${escapeHtml((contract?.data_inicio || "").slice(0, 10))}" required /></div>
          <div class="field"><label>Data de fim</label><input name="data_fim" type="date" value="${escapeHtml((contract?.data_fim || "").slice(0, 10))}" required /></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Status</label><input name="status" value="${escapeHtml(contract?.status || "ativo")}" required /></div>
          <div class="field"><label>PDF do contrato</label><input name="contrato" type="file" accept=".pdf" /></div>
        </div>
        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">${contract ?"Salvar" : "Cadastrar"}</button>
        </div>
      </form>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  bindModalForm(async (formData) => {
    const method = contract ?"PUT" : "POST";
    const endpoint = contract ?`/contratos/${contract.id}` : "/contratos";
    await apiRequest(endpoint, {
      method,
      body: formData,
      isForm: true,
    });
    closeModal();
    showToast(
      "success",
      contract ?"Contrato atualizado" : "Contrato cadastrado",
      "Operação concluída com sucesso.",
    );
    await refreshAllData();
  });
}

function confirmDeleteContract(id) {
  openModal(
    "Excluir contrato",
    "<p>Tem certeza de que deseja excluir este contrato?</p>",
    `
      <button class="btn btn-outline" data-close-modal>Cancelar</button>
      <button class="btn btn-primary" id="confirmDeleteContract" style="background: var(--danger);">Excluir</button>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  modalBox
    .querySelector("#confirmDeleteContract")
    ?.addEventListener("click", async () => {
      try {
        await apiRequest(`/contratos/${id}`, { method: "DELETE" });
        closeModal();
        showToast(
          "success",
          "Contrato removido",
          "Registro excluído com sucesso.",
        );
        await refreshAllData();
      } catch (error) {
        showToast("error", "Contrato", error.message);
      }
    });
}

function renderVisitas(rows = state.visitas) {
  const table = document.getElementById("tableVisitas");
  renderTextTable(
    table,
    [
      {
        label: "Visita",
        render: (item) =>
          `<div class="cell-title"><strong>${escapeHtml(item.codigo || `#${item.id}`)}</strong><span>${escapeHtml(item.imovel || "-")}</span></div>`,
      },
      {
        label: "Usuário",
        render: (item) => escapeHtml(item.locatario || "-"),
      },
      {
        label: "Proprietário",
        render: (item) => escapeHtml(item.proprietario || "-"),
      },
      {
        label: "Data",
        render: (item) => escapeHtml(formatDate(item.data_visita)),
      },
      { label: "Horário", render: (item) => escapeHtml(item.horario || "-") },
      {
        label: "Origem",
        render: (item) =>
          escapeHtml(
            String(item.origem || "").toUpperCase() === "ADMIN"
              ? "Admin"
              : item.origem || "-",
          ),
      },
      { label: "Status", render: (item) => getVisitaStatusBadge(item.status) },
      {
        label: "Ações",
        render: (item) => `
          <div class="row-actions">
            <button class="view" data-visit-view="${item.id}"><i class="fa-solid fa-eye"></i></button>
            <button class="edit" data-visit-edit="${item.id}"><i class="fa-solid fa-pen"></i></button>
            <button class="edit" data-visit-approve="${item.id}"><i class="fa-solid fa-check"></i></button>
            <button class="del" data-visit-cancel="${item.id}"><i class="fa-solid fa-ban"></i></button>
          </div>
        `,
      },
    ],
    rows,
    "Nenhum dado disponível.",
  );

  renderStatRow("page-visitas", [
    state.visitas.filter(
      (item) => formatDate(item.data_visita) === formatDate(new Date()),
    ).length,
    state.visitas.length,
    countVisitasByStatus("APROVADA"),
    countVisitasByStatus("CANCELADA"),
  ]);

  table.querySelectorAll("[data-visit-view]").forEach((button) => {
    button.addEventListener("click", () =>
      openVisitDetails(button.dataset.visitView),
    );
  });
  table.querySelectorAll("[data-visit-edit]").forEach((button) => {
    button.addEventListener("click", () =>
      openVisitForm(button.dataset.visitEdit),
    );
  });
  table.querySelectorAll("[data-visit-approve]").forEach((button) => {
    button.addEventListener("click", () =>
      updateVisitStatus(button.dataset.visitApprove, "aprovar"),
    );
  });
  table.querySelectorAll("[data-visit-cancel]").forEach((button) => {
    button.addEventListener("click", () =>
      openVisitReasonModal(button.dataset.visitCancel, "cancelar"),
    );
  });
}

async function openVisitDetails(id) {
  try {
    const visit = await apiRequest(`/visitas/${id}`);
    openModal(
      visit.codigo || `Visita #${id}`,
      buildDetailGrid([
        { label: "Código", value: escapeHtml(visit.codigo || `#${visit.id}`) },
        { label: "Imóvel", value: escapeHtml(visit.imovel || visit.titulo || "-") },
        { label: "Usuário", value: escapeHtml(visit.locatario || visit.visitante || "-") },
        { label: "Proprietário", value: escapeHtml(visit.proprietario || "-") },
        { label: "Data", value: escapeHtml(formatDate(visit.data_visita)) },
        { label: "Horário", value: escapeHtml(visit.horario || "-") },
        {
          label: "Origem",
          value: escapeHtml(
            String(visit.origem || "").toUpperCase() === "ADMIN"
              ? "Admin"
              : visit.origem || "-",
          ),
        },
        { label: "Status", value: getVisitaStatusBadge(visit.status) },
        { label: "Observações", value: escapeHtml(visit.observacoes || "-") },
      ]),
      `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
    );
    modalBox
      .querySelector("[data-close-modal]")
      ?.addEventListener("click", closeModal);
  } catch (error) {
    showToast("error", "Visita", error.message);
  }
}

function getAdminVisitErrorMessage(error) {
  const message = String(error?.message || "");

  if (error.status === 409) {
    return "Já existe uma visita agendada para este imóvel nesse horário.";
  }

  if (message.toLowerCase().includes("imovel") || message.toLowerCase().includes("imóvel")) {
    return message || "Este imóvel não está disponível para visita.";
  }

  if (message.toLowerCase().includes("usuario") || message.toLowerCase().includes("usuário")) {
    return message || "Este usuário não pode receber uma visita.";
  }

  if ([400, 422, 429].includes(error.status)) {
    return message || "Não foi possível agendar a visita. Tente novamente.";
  }

  return "Não foi possível agendar a visita. Tente novamente.";
}

function formatAdminVisitAddress(imovel) {
  return [imovel?.endereco, imovel?.cidade, imovel?.estado]
    .filter(Boolean)
    .join(" - ");
}

function renderAdminVisitImovel(imovel, selectedId) {
  const selected = String(imovel.id) === String(selectedId);
  const foto = normalizeUploadUrl(imovel.foto) || imovel.foto || "";
  const image = foto
    ? `<img class="admin-visit-thumb" src="${escapeHtml(foto)}" alt="${escapeHtml(imovel.titulo || "Imóvel")}" />`
    : `<span class="admin-visit-thumb empty"><i class="fa-solid fa-house"></i></span>`;

  return `
    <button
      type="button"
      class="admin-visit-option${selected ? " active" : ""}"
      data-admin-visit-imovel="${escapeHtml(imovel.id)}"
      aria-pressed="${selected ? "true" : "false"}"
    >
      ${image}
      <span class="admin-visit-option-body">
        <strong>${escapeHtml(imovel.titulo || `Imóvel #${imovel.id}`)}</strong>
        <span>${escapeHtml(formatAdminVisitAddress(imovel) || "Endereço não informado")}</span>
        <small>${escapeHtml(imovel.proprietario_nome || "Proprietário não informado")}</small>
      </span>
    </button>
  `;
}

function renderAdminVisitUsuario(usuario, selectedId) {
  const selected = String(usuario.id) === String(selectedId);

  return `
    <button
      type="button"
      class="admin-visit-option${selected ? " active" : ""}"
      data-admin-visit-usuario="${escapeHtml(usuario.id)}"
      aria-pressed="${selected ? "true" : "false"}"
    >
      ${renderUserPhotoName(usuario, usuario.email || `#${usuario.id}`)}
      <span class="admin-visit-option-meta">${escapeHtml(usuario.telefone || "-")}</span>
    </button>
  `;
}

function openVisitEditForm(id) {
  const visit = state.visitas.find((item) => String(item.id) === String(id));

  if (!visit) {
    showToast("error", "Visita", "Visita não encontrada.");
    return;
  }

  openModal(
    "Editar visita",
    `
      <form id="visitEditForm">
        <div class="field-row">
          <div class="field">
            <label>Data da visita</label>
            <input name="data_visita" type="date" value="${escapeHtml((visit.data_visita || "").slice(0, 10))}" required />
          </div>
          <div class="field">
            <label>Horário</label>
            <input name="horario" type="time" value="${escapeHtml((visit.horario || "").slice(0, 5))}" required />
          </div>
        </div>
        <div class="field">
          <label>Observações</label>
          <input name="observacoes" value="${escapeHtml(visit.observacoes || "")}" />
        </div>
        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">Salvar</button>
        </div>
      </form>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);

  bindModalForm(async (formData) => {
    await apiRequest(`/visitas/${visit.id}`, {
      method: "PUT",
      body: JSON.stringify({
        data_visita: formData.get("data_visita"),
        horario: formData.get("horario"),
        observacoes: formData.get("observacoes"),
      }),
    });

    closeModal();
    showToast("success", "Visita atualizada", "Operação concluída com sucesso.");
    await refreshAllData();
  });
}

function openVisitForm(id = null) {
  if (id) {
    openVisitEditForm(id);
    return;
  }

  let imoveis = [];
  let usuarios = [];
  let selectedImovel = null;
  let selectedUsuario = null;
  let imovelPagina = 1;
  let usuarioPagina = 1;
  let imovelTotalPaginas = 1;
  let usuarioTotalPaginas = 1;
  let imovelSearchTimer = null;
  let usuarioSearchTimer = null;
  let reviewMode = false;
  let submitting = false;
  const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);

  openModal(
    "Agendar visita",
    `
      <form id="adminVisitForm" class="admin-visit-form">
        <p class="admin-visit-description">
          Selecione um imóvel e um usuário para criar uma visita aprovada.
        </p>

        <div class="admin-visit-section">
          <div class="field">
            <label>Buscar imóvel</label>
            <input id="adminVisitImovelSearch" type="search" placeholder="Título, endereço, cidade ou proprietário" autocomplete="off" />
          </div>
          <label>Lista de imóveis disponíveis</label>
          <div id="adminVisitImovelResults" class="admin-visit-results"></div>
          <button type="button" class="btn btn-outline btn-sm admin-visit-more" id="adminVisitImovelMore" hidden>Carregar mais</button>
        </div>

        <div class="admin-visit-section">
          <label>Imóvel selecionado</label>
          <div id="adminVisitSelectedImovel" class="admin-visit-selected empty">Nenhum imóvel selecionado.</div>
        </div>

        <div class="admin-visit-section">
          <div class="field">
            <label>Buscar usuário</label>
            <input id="adminVisitUsuarioSearch" type="search" placeholder="Nome, e-mail ou telefone" autocomplete="off" />
          </div>
          <label>Lista de usuários</label>
          <div id="adminVisitUsuarioResults" class="admin-visit-results"></div>
          <button type="button" class="btn btn-outline btn-sm admin-visit-more" id="adminVisitUsuarioMore" hidden>Carregar mais</button>
        </div>

        <div class="admin-visit-section">
          <label>Usuário selecionado</label>
          <div id="adminVisitSelectedUsuario" class="admin-visit-selected empty">Nenhum usuário selecionado.</div>
        </div>

        <div class="field-row">
          <div class="field">
            <label>Data da visita</label>
            <input id="adminVisitDate" name="data_visita" type="date" min="${escapeHtml(hoje)}" required />
          </div>
          <div class="field">
            <label>Horário</label>
            <input id="adminVisitTime" name="horario" type="time" step="900" required />
          </div>
        </div>

        <div class="field">
          <label>Observações opcionais</label>
          <input id="adminVisitNotes" name="observacoes" maxlength="1000" />
        </div>

        <div id="adminVisitConfirmation" class="admin-visit-confirmation" hidden></div>
        <p id="adminVisitFeedback" class="admin-visit-feedback" hidden></p>

        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" id="adminVisitBack" hidden>Voltar</button>
          <button type="button" class="btn btn-outline" data-close-modal id="adminVisitCancel">Cancelar</button>
          <button type="submit" class="btn btn-primary" id="adminVisitSubmit">Revisar agendamento</button>
        </div>
      </form>
    `,
  );

  modalBox.classList.add("modal-admin-visit");

  const form = modalBox.querySelector("#adminVisitForm");
  const imovelSearch = modalBox.querySelector("#adminVisitImovelSearch");
  const usuarioSearch = modalBox.querySelector("#adminVisitUsuarioSearch");
  const imovelResults = modalBox.querySelector("#adminVisitImovelResults");
  const usuarioResults = modalBox.querySelector("#adminVisitUsuarioResults");
  const selectedImovelBox = modalBox.querySelector("#adminVisitSelectedImovel");
  const selectedUsuarioBox = modalBox.querySelector("#adminVisitSelectedUsuario");
  const imovelMore = modalBox.querySelector("#adminVisitImovelMore");
  const usuarioMore = modalBox.querySelector("#adminVisitUsuarioMore");
  const dateInput = modalBox.querySelector("#adminVisitDate");
  const timeInput = modalBox.querySelector("#adminVisitTime");
  const notesInput = modalBox.querySelector("#adminVisitNotes");
  const confirmationBox = modalBox.querySelector("#adminVisitConfirmation");
  const feedback = modalBox.querySelector("#adminVisitFeedback");
  const backButton = modalBox.querySelector("#adminVisitBack");
  const cancelButton = modalBox.querySelector("#adminVisitCancel");
  const submitButton = modalBox.querySelector("#adminVisitSubmit");

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);

  function setFeedback(message = "") {
    feedback.hidden = !message;
    feedback.textContent = message;
  }

  function resetReview() {
    if (!reviewMode) return;
    reviewMode = false;
    confirmationBox.hidden = true;
    confirmationBox.innerHTML = "";
    backButton.hidden = true;
    cancelButton.hidden = false;
    submitButton.textContent = "Revisar agendamento";
  }

  function validateVisitSelection() {
    if (!selectedImovel) return "Selecione um imóvel disponível.";
    if (!selectedUsuario) return "Selecione um usuário.";
    if (!dateInput.value) return "Informe a data da visita.";
    if (!timeInput.value) return "Informe o horário da visita.";

    const dataHora = new Date(`${dateInput.value}T${timeInput.value}:00`);

    if (Number.isNaN(dataHora.getTime()) || dataHora <= new Date()) {
      return "A data da visita não pode estar no passado.";
    }

    return "";
  }

  function renderSelectedBoxes() {
    if (selectedImovel) {
      selectedImovelBox.className = "admin-visit-selected";
      selectedImovelBox.innerHTML = `
        <strong>${escapeHtml(selectedImovel.titulo || `Imóvel #${selectedImovel.id}`)}</strong>
        <span>${escapeHtml(formatAdminVisitAddress(selectedImovel) || "Endereço não informado")}</span>
        <small>${escapeHtml(selectedImovel.proprietario_nome || "Proprietário não informado")}</small>
      `;
    } else {
      selectedImovelBox.className = "admin-visit-selected empty";
      selectedImovelBox.textContent = "Nenhum imóvel selecionado.";
    }

    if (selectedUsuario) {
      selectedUsuarioBox.className = "admin-visit-selected";
      selectedUsuarioBox.innerHTML = `
        <strong>${escapeHtml(selectedUsuario.nome || `Usuário #${selectedUsuario.id}`)}</strong>
        <span>${escapeHtml(selectedUsuario.email || "-")}</span>
        <small>${escapeHtml(selectedUsuario.telefone || "-")}</small>
      `;
    } else {
      selectedUsuarioBox.className = "admin-visit-selected empty";
      selectedUsuarioBox.textContent = "Nenhum usuário selecionado.";
    }
  }

  function renderConfirmation() {
    confirmationBox.hidden = false;
    confirmationBox.innerHTML = `
      <strong>Você deseja realmente agendar esta visita?</strong>
      <div>
        <span>Imóvel: ${escapeHtml(selectedImovel.titulo || `Imóvel #${selectedImovel.id}`)}</span>
        <span>Código: #${escapeHtml(selectedImovel.id)}</span>
        <span>Endereço: ${escapeHtml(formatAdminVisitAddress(selectedImovel) || "-")}</span>
        <span>Proprietário: ${escapeHtml(selectedImovel.proprietario_nome || "-")}</span>
      </div>
      <div>
        <span>Usuário: ${escapeHtml(selectedUsuario.nome || "-")}</span>
        <span>E-mail: ${escapeHtml(selectedUsuario.email || "-")}</span>
        <span>Telefone: ${escapeHtml(selectedUsuario.telefone || "-")}</span>
      </div>
      <div>
        <span>Data: ${escapeHtml(formatDate(dateInput.value))}</span>
        <span>Horário: ${escapeHtml(timeInput.value)}</span>
      </div>
      <p>Esta visita será registrada como aprovada e ficará disponível no painel do usuário selecionado.</p>
    `;
    reviewMode = true;
    backButton.hidden = false;
    cancelButton.hidden = true;
    submitButton.textContent = "Confirmar agendamento";
  }

  function bindImovelSelection() {
    imovelResults.querySelectorAll("[data-admin-visit-imovel]").forEach((button) => {
      button.addEventListener("click", () => {
        selectedImovel = imoveis.find(
          (imovel) => String(imovel.id) === String(button.dataset.adminVisitImovel),
        );
        setFeedback("");
        resetReview();
        renderImoveis();
        renderSelectedBoxes();
      });
    });
  }

  function bindUsuarioSelection() {
    usuarioResults.querySelectorAll("[data-admin-visit-usuario]").forEach((button) => {
      button.addEventListener("click", () => {
        selectedUsuario = usuarios.find(
          (usuario) => String(usuario.id) === String(button.dataset.adminVisitUsuario),
        );
        setFeedback("");
        resetReview();
        renderUsuarios();
        renderSelectedBoxes();
      });
    });
  }

  function renderImoveis() {
    if (!imoveis.length) {
      imovelResults.innerHTML = '<p class="finance-note">Nenhum imóvel disponível encontrado.</p>';
      imovelMore.hidden = true;
      return;
    }

    imovelResults.innerHTML = imoveis
      .map((imovel) => renderAdminVisitImovel(imovel, selectedImovel?.id))
      .join("");
    imovelMore.hidden = imovelPagina >= imovelTotalPaginas;
    bindImovelSelection();
  }

  function renderUsuarios() {
    if (!usuarios.length) {
      usuarioResults.innerHTML = '<p class="finance-note">Nenhum usuário encontrado.</p>';
      usuarioMore.hidden = true;
      return;
    }

    usuarioResults.innerHTML = usuarios
      .map((usuario) => renderAdminVisitUsuario(usuario, selectedUsuario?.id))
      .join("");
    usuarioMore.hidden = usuarioPagina >= usuarioTotalPaginas;
    bindUsuarioSelection();
  }

  async function loadImoveis({ pagina = 1, append = false } = {}) {
    if (!append) {
      imovelResults.innerHTML = '<p class="finance-note">Carregando imóveis...</p>';
    }

    const params = new URLSearchParams({ pagina: String(pagina), limite: "8" });
    const busca = String(imovelSearch.value || "").trim();

    if (busca) params.set("busca", busca);

    try {
      const response = await apiRequest(`/admin/imoveis-disponiveis-visita?${params.toString()}`);
      const novos = Array.isArray(response?.imoveis) ? response.imoveis : [];
      imoveis = append ? [...imoveis, ...novos] : novos;
      imovelPagina = Number(response?.paginacao?.pagina || pagina);
      imovelTotalPaginas = Number(response?.paginacao?.total_paginas || 1);
      renderImoveis();
    } catch (error) {
      imoveis = append ? imoveis : [];
      imovelResults.innerHTML = '<p class="finance-note">Não foi possível carregar os imóveis.</p>';
      imovelMore.hidden = true;
      setFeedback(error.message || "Não foi possível carregar os imóveis.");
    }
  }

  async function loadUsuarios({ pagina = 1, append = false } = {}) {
    if (!append) {
      usuarioResults.innerHTML = '<p class="finance-note">Carregando usuários...</p>';
    }

    const params = new URLSearchParams({ pagina: String(pagina), limite: "8" });
    const busca = String(usuarioSearch.value || "").trim();

    if (busca) params.set("busca", busca);

    try {
      const response = await apiRequest(`/admin/usuarios-disponiveis-visita?${params.toString()}`);
      const novos = Array.isArray(response?.usuarios) ? response.usuarios : [];
      usuarios = append ? [...usuarios, ...novos] : novos;
      usuarioPagina = Number(response?.paginacao?.pagina || pagina);
      usuarioTotalPaginas = Number(response?.paginacao?.total_paginas || 1);
      renderUsuarios();
    } catch (error) {
      usuarios = append ? usuarios : [];
      usuarioResults.innerHTML = '<p class="finance-note">Não foi possível carregar os usuários.</p>';
      usuarioMore.hidden = true;
      setFeedback(error.message || "Não foi possível carregar os usuários.");
    }
  }

  imovelSearch.addEventListener("input", () => {
    window.clearTimeout(imovelSearchTimer);
    imovelSearchTimer = window.setTimeout(() => {
      selectedImovel = null;
      imovelPagina = 1;
      resetReview();
      renderSelectedBoxes();
      loadImoveis({ pagina: 1 });
    }, 300);
  });

  usuarioSearch.addEventListener("input", () => {
    window.clearTimeout(usuarioSearchTimer);
    usuarioSearchTimer = window.setTimeout(() => {
      selectedUsuario = null;
      usuarioPagina = 1;
      resetReview();
      renderSelectedBoxes();
      loadUsuarios({ pagina: 1 });
    }, 300);
  });

  [dateInput, timeInput, notesInput].forEach((input) => {
    input.addEventListener("input", () => {
      setFeedback("");
      resetReview();
    });
  });

  imovelMore.addEventListener("click", () => {
    loadImoveis({ pagina: imovelPagina + 1, append: true });
  });
  usuarioMore.addEventListener("click", () => {
    loadUsuarios({ pagina: usuarioPagina + 1, append: true });
  });
  backButton.addEventListener("click", resetReview);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (submitting) return;

    const validationMessage = validateVisitSelection();

    if (validationMessage) {
      setFeedback(validationMessage);
      return;
    }

    if (!reviewMode) {
      setFeedback("");
      renderConfirmation();
      return;
    }

    submitting = true;
    submitButton.disabled = true;
    submitButton.textContent = "Agendando...";
    setFeedback("");

    try {
      await apiRequest("/admin/visitas", {
        method: "POST",
        body: JSON.stringify({
          imovel_id: selectedImovel.id,
          usuario_id: selectedUsuario.id,
          data_visita: dateInput.value,
          horario: timeInput.value,
          observacoes: notesInput.value,
        }),
      });

      closeModal();
      showToast(
        "success",
        "Visita agendada",
        "Visita agendada e aprovada com sucesso.",
      );
      await refreshAllData();
    } catch (error) {
      const message = getAdminVisitErrorMessage(error);
      setFeedback(message);
      showToast("error", "Visita", message);
    } finally {
      submitting = false;
      submitButton.disabled = false;
      submitButton.textContent = "Confirmar agendamento";
    }
  });

  renderSelectedBoxes();
  loadImoveis();
  loadUsuarios();
}

function openVisitReasonModal(id, action) {
  const label = action === "cancelar" ?"cancelar" : "recusar";

  openModal(
    `${label[0].toUpperCase()}${label.slice(1)} visita`,
    `
      <form id="visitReasonForm">
        <div class="field-row">
          <div class="field">
            <label>Motivo</label>
            <input name="motivo" required />
          </div>
        </div>
        <div class="modal-foot" style="padding: 0; border-top: none; margin-top: 18px;">
          <button type="button" class="btn btn-outline" data-close-modal>Cancelar</button>
          <button type="submit" class="btn btn-primary">${label[0].toUpperCase()}${label.slice(1)}</button>
        </div>
      </form>
    `,
  );

  modalBox
    .querySelector("[data-close-modal]")
    ?.addEventListener("click", closeModal);
  bindModalForm(async (formData) => {
    await apiRequest(`/visitas/${id}/${action}`, {
      method: "PATCH",
      body: JSON.stringify({ motivo: formData.get("motivo") }),
    });
    closeModal();
    showToast("success", "Visita atualizada", "Status alterado com sucesso.");
    await refreshAllData();
  });
}

async function updateVisitStatus(id, action) {
  try {
    await apiRequest(`/visitas/${id}/${action}`, {
      method: "PATCH",
      body: JSON.stringify({}),
    });
    showToast("success", "Visita atualizada", "Status alterado com sucesso.");
    await refreshAllData();
  } catch (error) {
    showToast("error", "Visita", error.message);
  }
}

function renderPagamentos(rows = state.pagamentos) {
  const table = document.getElementById("tablePagamentosFull");
  const list = document.getElementById("listPagamentosDash");

  renderTextTable(
    table,
    [
      {
        label: "Pagamento",
        render: (item) =>
          `<div class="cell-title"><strong>#${escapeHtml(item.id)}</strong><span>${escapeHtml(item.external_reference || "-")}</span></div>`,
      },
      {
        label: "Contrato",
        render: (item) => escapeHtml(item.contrato_codigo || item.contrato_id || "-"),
      },
      {
        label: "Referência",
        render: (item) => escapeHtml(item.referencia_mes || "-"),
      },
      {
        label: "Parcela",
        render: (item) => escapeHtml(item.numero_parcela || "-"),
      },
      { label: "Locatario", render: (item) => escapeHtml(item.locatario || "-") },
      {
        label: "Valor",
        render: (item) => escapeHtml(formatCurrency(item.valor_total ?? item.valor)),
      },
      {
        label: "Comissao",
        render: (item) => escapeHtml(formatCurrency(item.valor_comissao || 0)),
      },
      {
        label: "Proprietario",
        render: (item) => escapeHtml(item.proprietario || "-"),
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
        label: "Criado em",
        render: (item) => escapeHtml(formatDateTime(item.criado_em)),
      },
      {
        label: "Acoes",
        render: (item) => `
          <div class="row-actions">
            <button class="view" data-payment-view="${escapeHtml(item.id)}" title="Visualizar pagamento">
              <i class="fa-solid fa-eye"></i>
            </button>
            <button class="edit" data-payment-status="${escapeHtml(item.id)}" title="Consultar status oficial">
              <i class="fa-solid fa-rotate"></i>
            </button>
          </div>
        `,
      },
    ],
    rows,
    "Nenhum pagamento encontrado.",
  );

  renderMiniList(
    list,
    state.pagamentos.slice(0, 5),
    (item) => `
      <div class="mini-item">
        <div class="info">
          <strong>${escapeHtml(item.contrato_codigo || `Pagamento #${item.id}`)}</strong>
          <span>${escapeHtml(formatCurrency(item.valor_total ?? item.valor))}</span>
        </div>
        ${getPagamentoStatusBadge(item.status_exibicao || item.status)}
      </div>
    `,
    "Nenhum pagamento encontrado.",
  );

  table?.querySelectorAll("[data-payment-view]").forEach((button) => {
    button.addEventListener("click", () =>
      openPagamentoDetails(button.dataset.paymentView),
    );
  });

  table?.querySelectorAll("[data-payment-status]").forEach((button) => {
    button.addEventListener("click", () =>
      consultarPagamentoOficial(button.dataset.paymentStatus, button),
    );
  });
}

async function openPagamentoDetails(id) {
  try {
    const response = await apiRequest(`/pagamentos/${id}`);
    const pagamento = response?.pagamento || response;

    openModal(
      `Pagamento #${escapeHtml(pagamento.id || id)}`,
      buildDetailGrid([
        { label: "Mercado Pago", value: escapeHtml(pagamento.mercado_pago_payment_id || pagamento.mercado_pago_id || "-") },
        { label: "Preferencia", value: escapeHtml(pagamento.mercado_pago_preference_id || "-") },
        { label: "Contrato", value: escapeHtml(pagamento.contrato_codigo || pagamento.contrato_id || "-") },
        { label: "Referência", value: escapeHtml(pagamento.referencia_mes || "-") },
        { label: "Parcela", value: escapeHtml(pagamento.numero_parcela || "-") },
        { label: "Imovel", value: escapeHtml(pagamento.imovel || "-") },
        { label: "Locatario", value: escapeHtml(pagamento.locatario || "-") },
        { label: "Proprietario", value: escapeHtml(pagamento.proprietario || "-") },
        { label: "Valor total", value: escapeHtml(formatCurrency(pagamento.valor_total ?? pagamento.valor)) },
        { label: "Comissao", value: escapeHtml(formatCurrency(pagamento.valor_comissao || 0)) },
        { label: "Previsto proprietario", value: escapeHtml(formatCurrency(pagamento.valor_proprietario || 0)) },
        { label: "Status", value: getPagamentoStatusBadge(pagamento.status_exibicao || pagamento.status) },
        { label: "Vencimento", value: escapeHtml(formatDate(pagamento.vencimento)) },
        { label: "Forma", value: escapeHtml(pagamento.forma_pagamento || pagamento.metodo || "-") },
        { label: "Pago em", value: escapeHtml(formatDateTime(pagamento.pago_em)) },
      ]),
      `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
    );
    modalBox
      .querySelector("[data-close-modal]")
      ?.addEventListener("click", closeModal);
  } catch (error) {
    showToast("error", "Pagamento", error.message);
  }
}

async function consultarPagamentoOficial(id, button = null) {
  const originalHtml = button?.innerHTML;

  if (button) {
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
  }

  try {
    const resultado = await apiRequest(`/pagamentos/${id}/status`);
    showToast(
      "success",
      "Status atualizado",
      `Pagamento ${resultado.pagamento_id}: ${resultado.status || "sem status"}.`,
    );
    await loadFinanceiroAdmin();
    await safeLoad("pagamentos", "/admin/financeiro/transacoes");
    renderAdminFinanceiro();
    renderPagamentos();
  } catch (error) {
    showToast("error", "Pagamento", error.message);
  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = originalHtml;
    }
  }
}

function attachPageButtons() {
  document
    .getElementById("adminProfileBtn")
    ?.addEventListener("click", (event) => {
      event.preventDefault();
      openAdminProfileModal();
    });
  document
    .querySelector("#page-imoveis .btn-gold")
    ?.addEventListener("click", () => openImovelForm());
  document
    .querySelector("#page-contratos .btn-gold")
    ?.addEventListener("click", () => openContractForm());
  document
    .querySelector("#page-visitas .btn-gold")
    ?.addEventListener("click", () => openVisitForm());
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

function renderWithTemporaryState(key, filteredItems, renderFn) {
  const original = state[key];
  state[key] = filteredItems;
  renderFn();
  state[key] = original;
}

function applyGlobalSearch() {
  const page = document.querySelector(".page.active")?.id;
  const term =
    document.getElementById("globalSearch")?.value.trim().toLowerCase() || "";

  if (!term) {
    renderUsers();
    renderAdminUsers();
    renderProprietarios();
    renderLocatarios();
    renderContratos();
    renderVisitas();
    renderImoveis();
    renderPagamentos();
    renderAdminFinanceiro();
    return;
  }

  switch (page) {
    case "page-usuarios":
      renderWithTemporaryState(
        "usuarios",
        filterCollection(state.usuarios, term, (user) => [
          user.nome,
          user.email,
          user.telefone,
          user.cpf,
          user.perfil,
          user.id,
        ]),
        renderUsers,
      );
      break;
    case "page-configuracoes":
      renderWithTemporaryState(
        "usuarios",
        filterCollection(state.usuarios, term, (user) => [
          user.nome,
          user.email,
          user.telefone,
          user.cpf,
          user.perfil,
          user.id,
        ]),
        renderAdminUsers,
      );
      break;
    case "page-proprietarios":
      renderWithTemporaryState(
        "proprietarios",
        filterCollection(state.proprietarios, term, (owner) => [
          owner.nome,
          owner.email,
          owner.telefone,
          owner.cpf,
          owner.status,
          owner.id,
        ]),
        renderProprietarios,
      );
      break;
    case "page-locatarios":
      renderWithTemporaryState(
        "locatarios",
        filterCollection(state.locatarios, term, (tenant) => [
          tenant.nome,
          tenant.email,
          tenant.telefone,
          tenant.cpf,
          tenant.id,
        ]),
        renderLocatarios,
      );
      break;
    case "page-contratos":
      renderWithTemporaryState(
        "contratos",
        filterCollection(state.contratos, term, (contract) => [
          contract.codigo,
          contract.imovel,
          contract.proprietario,
          contract.locatario,
          contract.status,
          contract.id,
        ]),
        renderContratos,
      );
      break;
    case "page-visitas":
      renderWithTemporaryState(
        "visitas",
        filterCollection(state.visitas, term, (visit) => [
          visit.codigo,
          visit.imovel,
          visit.locatario,
          visit.proprietario,
          visit.status,
          visit.id,
        ]),
        renderVisitas,
      );
      break;
    case "page-imoveis":
    case "page-dashboard":
      renderImoveis(
        filterCollection(state.imoveis, term, (item) => [
          item.titulo,
          item.cidade,
          item.bairro,
          item.tipo,
          item.status,
          item.id,
        ]),
      );
      break;
    case "page-pagamentos":
      renderPagamentos(
        filterCollection(state.pagamentos, term, (item) => [
          item.id,
          item.contrato_codigo,
          item.contrato_id,
          item.external_reference,
          item.referencia_mes,
          item.numero_parcela,
          item.vencimento,
          item.locatario,
          item.proprietario,
          item.status,
          item.status_exibicao,
        ]),
      );
      break;
    default:
      break;
  }
}

function attachFilters() {
  const filtrarImoveisPorStatus = (label) => {
    if (label === "todos") return state.imoveis;

    return state.imoveis.filter((item) => {
      const status = normalizeFilterText(item.status);

      if (label === "em negociacao") {
        return status.includes("negociacao");
      }

      return status === label;
    });
  };

  bindChipGroup("adminDashboardImoveisFilter", (label) => {
    renderImoveis(filtrarImoveisPorStatus(label));
  });

  bindChipGroup("adminUsuariosPerfilFilter", (label) => {
    const rows =
      label === "todos"
        ?state.usuarios
        : state.usuarios.filter((user) => {
            const perfil = normalizeFilterText(user.perfil);
            const alvo = label === "administrador" ?"admin" : label;

            return perfil === alvo;
          });

    renderUsers(rows);
  });

  bindChipGroup("adminUsuariosOrdenacao", () => {
    renderUsers(sortedByText(state.usuarios, (user) => user.nome));
  });

  bindChipGroup("adminImoveisStatusFilter", (label) => {
    renderImoveis(filtrarImoveisPorStatus(label));
  });

  bindChipGroup("adminImoveisOrdenacao", () => {
    renderImoveis(sortedByNumber(state.imoveis, (item) => item.valor));
  });

  bindChipGroup("adminContratosFilter", (label) => {
    const rows =
      label === "todos"
        ?state.contratos
        : state.contratos.filter((contrato) => {
            const finalidade = normalizeFilterText(
              contrato.finalidade || contrato.tipo || contrato.tipo_contrato,
            );
            const status = normalizeFilterText(contrato.status);

            if (label === "locacao") {
              return matchesAnyNormalized(finalidade, ["locacao", "aluguel"]);
            }

            if (label === "venda") {
              return matchesNormalized(finalidade, "venda");
            }

            if (label === "encerrados") {
              return ["encerrado", "cancelado", "finalizado"].some((item) =>
                status.includes(item),
              );
            }

            return false;
          });

    renderContratos(rows);
  });

  bindChipGroup("adminPagamentosFilter", (label) => {
    if (label === "todos") {
      renderPagamentos();
      return;
    }

    const statusMap = {
      aprovado: ["approved", "aprovado"],
      pendente: ["pending", "in_process", "pendente"],
      atrasado: ["overdue"],
      recusado: ["rejected", "charged_back"],
      cancelado: ["cancelled", "canceled", "cancelado"],
    };
    const statuses = statusMap[label] || [];

    renderPagamentos(
      state.pagamentos.filter((pagamento) =>
        statuses.includes(
          normalizeFilterText(pagamento.status_exibicao || pagamento.status),
        ),
      ),
    );
  });

  const globalSearch = document.getElementById("globalSearch");
  globalSearch?.addEventListener("input", applyGlobalSearch);
}

function setupAdminSettings() {
  document.querySelectorAll("[data-admin-config]").forEach((item) => {
    item.addEventListener("click", () => item.classList.toggle("on"));
  });

  document
    .getElementById("inviteAdminBtn")
    ?.addEventListener("click", openAdminInviteModal);
}

function activateSettingsPanel(settingsId) {
  const targetButton = document.querySelector(
    `.settings-nav button[data-settings="${settingsId}"]`,
  );
  const grid = targetButton?.closest(".settings-grid");

  if (!targetButton || !grid) return;

  grid
    .querySelectorAll(".settings-nav button")
    .forEach((item) => item.classList.remove("active"));
  grid
    .querySelectorAll(".settings-panel")
    .forEach((item) => item.classList.remove("active"));

  targetButton.classList.add("active");
  document.getElementById(settingsId)?.classList.add("active");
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

      if (link.dataset.settingsTarget) {
        activateSettingsPanel(link.dataset.settingsTarget);
      }
    });
  });

  document.querySelectorAll("[data-toggle]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      link.parentElement.classList.toggle("open");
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
    document.querySelectorAll(".dropdown").forEach((item) => {
      item.classList.remove("open");
    });
  });

  document.querySelectorAll(".settings-nav button").forEach((button) => {
    button.addEventListener("click", () => {
      activateSettingsPanel(button.dataset.settings);
    });
  });
}

function goToPage(pageKey) {
  document.querySelectorAll(".page").forEach((page) => {
    page.classList.remove("active");
  });

  document.getElementById(`page-${pageKey}`)?.classList.add("active");

  document.querySelectorAll(".nav-item[data-page]").forEach((item) => {
    item.classList.remove("active");
  });

  const navItem = document.querySelector(`.nav-item[data-page="${pageKey}"]`);
  navItem?.classList.add("active");
  applyGlobalSearch();
}

function handleInitialDeepLink() {
  const params = new URLSearchParams(window.location.search);
  const page = params.get("page");
  const action = params.get("action");

  if (page) {
    goToPage(page);
  }

  if (page === "imoveis" && action === "novo-imovel") {
    window.setTimeout(() => openImovelForm(), 0);
  }
}

async function refreshAllData() {
  showLoading();

  await Promise.all([
    loadPerfil(),
    loadAdminConfiguracoes(),
    loadFinanceiroAdmin(),
    loadDashboard(),
    safeLoad("usuarios", "/usuarios"),
    safeLoad("proprietarios", "/proprietarios"),
    safeLoad("locatarios", "/locatarios"),
    safeLoad("imoveis", "/imoveis"),
    safeLoad("contratos", "/contratos"),
    safeLoad("visitas", "/visitas"),
    safeLoad("pagamentos", "/admin/financeiro/transacoes"),
  ]);

  await loadImoveisImages();

  renderProfile();
  updateNotificationPlaceholders();
  renderAdminConfiguracoes();
  renderDashboardKpis();
  renderUsers();
  renderAdminUsers();
  renderProprietarios();
  renderLocatarios();
  renderImoveis();
  renderContratos();
  renderVisitas();
  renderAdminFinanceiro();
  renderPagamentos();
  hideLoading();
}

async function init() {
  if (!ensureAuthenticated()) return;

  setupNavigation();
  attachPageButtons();
  attachFilters();
  setupAdminSettings();

  const originalRefreshAllData = refreshAllData;
  refreshAllData = async () => {
    await originalRefreshAllData();
    applyGlobalSearch();
  };

  await refreshAllData();
  handleInitialDeepLink();
}

window.showToast = showToast;
window.addEventListener("load", init);
