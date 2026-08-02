/* =========================================================================
   PORTA CERTA - Dashboard do Locatario
   Integracao real com API usando JWT.
   ========================================================================= */

const API_URL = window.PortaCertaConfig.API_URL;
const resolvePath = window.PortaCertaConfig.resolvePath;
const publicErrorMessage = window.PortaCertaConfig.getPublicErrorMessage;

const state = {
  dashboard: null,
  visitas: [],
  favoritos: [],
  contratos: [],
  financeiro: null,
  mensalidades: [],
  avaliacoes: [],
  perfil: null,
  configuracoes: null,
};

const toastIcons = {
  success: "fa-circle-check",
  error: "fa-circle-xmark",
  info: "fa-circle-info",
  warning: "fa-triangle-exclamation",
};

const loadingOverlay = document.getElementById("loadingOverlay");
const modalOverlay = document.getElementById("modalOverlay");
const modalBox = document.getElementById("modalBox");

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

function normalizePerfil(perfil) {
  return String(perfil || "")
    .trim()
    .toLowerCase();
}

function redirectToLogin() {
  window.location.href = "../login/index.html";
}

function redirectByPerfil(perfil) {
  const normalized = normalizePerfil(perfil);

  if (normalized === "admin") {
    window.location.href = "../dashboard-admin/index.html";
    return;
  }

  if (normalized === "proprietario") {
    window.location.href = "../dashboard-proprietario/index.html";
    return;
  }

  window.location.href = "../login/index.html";
}

function ensureAuthenticated() {
  const token = getToken();
  const user = getStoredUser();

  if (!token) {
    redirectToLogin();
    return false;
  }

  const perfil = normalizePerfil(user?.perfil);

  if (perfil && perfil !== "locatario") {
    redirectByPerfil(perfil);
    return false;
  }

  return true;
}

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  redirectToLogin();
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
    showToast("error", "Sessão expirada", "Faça login novamente para continuar.");
    logout();
    throw new Error("Não autorizado.");
  }

  if (
    window.PortaCertaConfig?.handlePrivacyConsentRequired?.(response, payload)
  ) {
    return new Promise(() => {});
  }

  if (!response.ok) {
    const error = new Error(
      publicErrorMessage(payload, "Nao foi possivel concluir sua solicitacao."),
    );
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}

function mensagemPagamentoPorStatus(status, fallback) {
  const mensagens = {
    401: "Sua sessão expirou. Faça login novamente.",
    403: "Você não tem permissão para pagar este contrato.",
    404: "Contrato ou pagamento não encontrado.",
    409: "Este contrato não está disponível para pagamento agora.",
    429: "Muitas tentativas. Aguarde alguns instantes antes de tentar novamente.",
  };

  return mensagens[status] || fallback || "Não foi possível preparar o pagamento.";
}

function contratoPermitePagamento(contrato) {
  const valor =
    contrato?.valor ?? contrato?.valor_aluguel ?? contrato?.valor_mensal ?? 0;

  return (
    normalizeFilterText(contrato?.status) === "ativo" &&
    Number(valor) > 0
  );
}

async function iniciarPagamentoContrato(contratoId, trigger = null) {
  if (!contratoId) return;

  const originalHtml = trigger?.innerHTML;

  if (trigger) {
    trigger.disabled = true;
    trigger.classList.add("payment-loading");
    trigger.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Preparando pagamento...';
  }

  try {
    const response = await apiRequest("/pagamentos/mercado-pago/preferencia", {
      method: "POST",
      body: JSON.stringify({ contrato_id: Number(contratoId) }),
    });
    const checkoutUrl =
      response.initPoint || response.checkout_url || response.sandbox_checkout_url;

    if (!checkoutUrl) {
      throw new Error("Mercado Pago não retornou uma URL de checkout.");
    }

    window.location.href = checkoutUrl;
  } catch (error) {
    if (trigger) {
      trigger.disabled = false;
      trigger.classList.remove("payment-loading");
      trigger.innerHTML = originalHtml;
    }

    showToast(
      "error",
      "Pagamento",
      mensagemPagamentoPorStatus(error.status, error.message),
    );
  }
}

function showLoadingState() {
  loadingOverlay?.classList.add("show");
}

function hideLoadingState() {
  loadingOverlay?.classList.remove("show");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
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

function getActiveChipLabel(group) {
  return normalizeFilterText(group?.querySelector(".chip.active")?.textContent || "");
}

function renderFavoritosFiltrados(rows) {
  const original = state.favoritos;
  state.favoritos = rows;
  renderFavoritos();
  state.favoritos = original;
}

function visitaPassaFiltro(visita, label) {
  const status = normalizeFilterText(visita.status);

  if (!label || label === "todas") return true;
  if (label === "agendadas") return ["aprovada", "visita liberada"].includes(status);
  if (label === "pendentes") return status === "pendente";
  if (label === "concluidas") return ["realizada", "concluida", "concluido"].includes(status);
  if (label === "canceladas") return ["cancelada", "recusada"].includes(status);

  return true;
}

function contratoPassaFiltro(contrato, label) {
  const status = normalizeFilterText(contrato.status);

  if (!label || label === "todos") return true;
  if (label === "ativos") return ["ativo", "vigente"].includes(status);
  if (label === "em assinatura") return ["em assinatura", "pendente", "aguardando assinatura"].includes(status);
  if (label === "encerrados") return ["encerrado", "finalizado", "cancelado"].includes(status);

  return true;
}

function favoritoPassaFiltro(favorito, label) {
  const tipo = normalizeFilterText(favorito.tipo || favorito.finalidade);

  if (!label || label === "todos" || label === "menor valor") return true;
  if (label === "apartamentos") return tipo.includes("apartamento");
  if (label === "casas") return tipo.includes("casa");

  return true;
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

  toast.querySelector(".close-t")?.addEventListener("click", remove);
  window.setTimeout(remove, 5000);
}

function formatCurrency(value) {
  const number = Number(value || 0);
  return number.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("pt-BR");
}

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function formatTime(value) {
  if (!value) return "-";
  return String(value).slice(0, 5);
}

function extractList(payload, key) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.[key])) return payload[key];
  if (Array.isArray(payload?.dados)) return payload.dados;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
}

function getStatusBadge(status) {
  const normalized = String(status || "").toLowerCase();
  const map = {
    pendente: ["Pendente", "badge-amber"],
    aceita: ["Aceita", "badge-green"],
    aprovada: ["Aprovada", "badge-green"],
    aguardando_pagamento: ["Aguardando pagamento", "badge-amber"],
    visita_liberada: ["Liberada", "badge-green"],
    realizada: ["Realizada", "badge-navy"],
    concluida: ["Concluída", "badge-navy"],
    cancelada: ["Cancelada", "badge-red"],
    recusada: ["Recusada", "badge-red"],
    ativo: ["Ativo", "badge-green"],
    encerrado: ["Encerrado", "badge-gray"],
    cancelado: ["Cancelado", "badge-red"],
    approved: ["Pago", "badge-green"],
    pending: ["Pendente", "badge-amber"],
    in_process: ["Em análise", "badge-blue"],
    overdue: ["Atrasado", "badge-red"],
    rejected: ["Rejeitado", "badge-red"],
    cancelled: ["Cancelado", "badge-gray"],
    refunded: ["Reembolsado", "badge-blue"],
    charged_back: ["Contestação", "badge-red"],
  };
  const [label, cls] = map[normalized] || [status || "-", "badge-gray"];
  return `<span class="badge ${cls}">${escapeHtml(label)}</span>`;
}

function renderTextTable(target, columns, rows, emptyMessage) {
  if (!target) return;

  const head = columns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join("");

  if (!rows.length) {
    target.innerHTML = `
      <thead><tr>${head}</tr></thead>
      <tbody>
        <tr>
          <td colspan="${columns.length}">
            <div class="empty-state">
              <i class="fa-solid fa-inbox"></i>
              <strong>${escapeHtml(emptyMessage)}</strong>
              <span>Nenhum dado disponível</span>
            </div>
          </td>
        </tr>
      </tbody>
    `;
    return;
  }

  const body = rows
    .map((row) => `<tr>${columns.map((column) => `<td>${column.render(row)}</td>`).join("")}</tr>`)
    .join("");

  target.innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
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
        <span class="badge badge-gray">-</span>
      </div>
    `;
    return;
  }

  target.innerHTML = items.map(renderer).join("");
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function buildAddress(item) {
  return [item.endereco, item.numero, item.bairro, item.cidade, item.estado]
    .filter(Boolean)
    .join(", ");
}

async function loadDashboard() {
  state.dashboard = await apiRequest("/dashboard/locatario");
  renderDashboard();
}

async function iniciarPagamentoMensalidade(pagamentoId, trigger = null) {
  if (!pagamentoId) return;

  const originalHtml = trigger?.innerHTML;

  if (trigger) {
    trigger.disabled = true;
    trigger.classList.add("payment-loading");
    trigger.innerHTML =
      '<i class="fa-solid fa-spinner fa-spin"></i> Preparando pagamento...';
  }

  try {
    const response = await apiRequest(
      `/pagamentos/${encodeURIComponent(pagamentoId)}/mercado-pago/preferencia`,
      {
        method: "POST",
        body: JSON.stringify({}),
      },
    );
    const checkoutUrl =
      response.initPoint || response.checkout_url || response.sandbox_checkout_url;

    if (!checkoutUrl) {
      throw new Error("Mercado Pago nao retornou uma URL de checkout.");
    }

    window.location.href = checkoutUrl;
  } catch (error) {
    if (trigger) {
      trigger.disabled = false;
      trigger.classList.remove("payment-loading");
      trigger.innerHTML = originalHtml;
    }

    showToast(
      "error",
      "Mensalidade",
      mensagemPagamentoPorStatus(error.status, error.message),
    );
  }
}

async function loadVisitas() {
  state.visitas = extractList(await apiRequest("/visitas/minhas"), "visitas");
  renderVisitas();
}

async function loadFavoritos() {
  state.favoritos = extractList(await apiRequest("/favoritos"), "favoritos");
  renderFavoritos();
}

async function loadContratos() {
  state.contratos = extractList(await apiRequest("/contratos/meus"), "contratos");
  renderContratos();
}

async function loadFinanceiro() {
  const [resumoResponse, mensalidadesResponse] = await Promise.all([
    apiRequest("/pagamentos/financeiro/locatario/resumo"),
    apiRequest("/pagamentos/mensalidades"),
  ]);
  const mensalidades = extractList(mensalidadesResponse, "mensalidades");

  state.mensalidades = mensalidades;
  state.financeiro = {
    ...(resumoResponse?.resumo || resumoResponse || {}),
    mensalidades,
    historico: mensalidades,
  };
  renderFinanceiro();
}

async function loadAvaliacoes() {
  state.avaliacoes = extractList(await apiRequest("/avaliacoes/minhas"), "avaliacoes");
  renderAvaliacoes();
}

async function loadPerfil() {
  state.perfil = await apiRequest("/usuarios/me");
  atualizarUsuarioLocal(state.perfil);
  renderProfile();
}

async function loadConfiguracoes() {
  state.configuracoes = await apiRequest("/usuarios/configuracoes");
  renderConfiguracoes();
}

async function salvarPerfil(event) {
  event.preventDefault();

  const payload = {
    nome: document.getElementById("perfilNome")?.value.trim(),
    email: document.getElementById("perfilEmail")?.value.trim(),
    telefone: document.getElementById("perfilTelefone")?.value.trim(),
    cpf: document.getElementById("perfilCpf")?.value.trim(),
  };

  await apiRequest("/usuarios/me", {
    method: "PUT",
    body: JSON.stringify(payload),
  });

  showToast("success", "Perfil atualizado", "Seus dados foram salvos com sucesso.");
  await loadPerfil();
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
    ...(state.perfil || {}),
    foto_url: resultado.foto_url,
    foto_perfil: resultado.foto_perfil || resultado.foto_url,
  };

  atualizarUsuarioLocal(state.perfil);
  renderProfile();
  showToast(
    "success",
    "Foto atualizada",
    "Sua foto de perfil foi salva com sucesso.",
  );
}

async function cancelarVisita(id) {
  const visita = state.visitas.find((item) => String(item.id) === String(id));

  if (!visita) return;

  if (!["pendente", "aceita", "aprovada"].includes(String(visita.status || "").toLowerCase())) {
    showToast("warning", "Visita", "Esta visita nao pode mais ser cancelada.");
    return;
  }

  await apiRequest(`/visitas/${id}`, { method: "DELETE" });
  showToast("success", "Visita cancelada", "A visita foi cancelada com sucesso.");
  await refreshDashboardData();
}

async function adicionarFavorito(imovelId) {
  await apiRequest("/favoritos", {
    method: "POST",
    body: JSON.stringify({ imovel_id: imovelId }),
  });

  showToast("success", "Favorito", "Imóvel adicionado aos favoritos.");
  await refreshDashboardData();
}

async function removerFavorito(id) {
  await apiRequest(`/favoritos/${id}`, { method: "DELETE" });
  showToast("success", "Favorito removido", "O imóvel saiu da sua lista de favoritos.");
  await refreshDashboardData();
}

async function alterarSenha(event) {
  event.preventDefault();

  const senhaAtual = document.getElementById("senhaAtual")?.value || "";
  const novaSenha = document.getElementById("novaSenha")?.value || "";
  const confirmarNovaSenha =
    document.getElementById("confirmarNovaSenha")?.value || "";

  if (!senhaAtual || !novaSenha || !confirmarNovaSenha) {
    showToast("error", "Senha", "Preencha todos os campos de senha.");
    return;
  }

  if (novaSenha !== confirmarNovaSenha) {
    showToast("error", "Senha", "A confirmação não coincide com a nova senha.");
    return;
  }

  await apiRequest("/usuarios/senha", {
    method: "PUT",
    body: JSON.stringify({
      senha_atual: senhaAtual,
      nova_senha: novaSenha,
      confirmacao: confirmarNovaSenha,
    }),
  });

  event.target.reset();
  showToast("success", "Senha atualizada", "Sua senha foi alterada com sucesso.");
}

async function salvarConfiguracoes() {
  const payload = collectConfiguracoes();

  await apiRequest("/usuarios/configuracoes", {
    method: "PUT",
    body: JSON.stringify(payload),
  });

  state.configuracoes = payload;
  showToast("success", "Preferências salvas", "Suas configurações foram atualizadas.");
}

async function baixarMeusDados(button = null) {
  const originalHtml = button?.innerHTML;

  if (button) {
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Gerando...';
  }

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
    if (button) {
      button.disabled = false;
      button.innerHTML = originalHtml;
    }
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
    const originalHtml = submitButton?.innerHTML;

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Excluindo...';
    }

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
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.innerHTML = originalHtml;
      }
    }
  });
}

function renderDashboard() {
  const resumo = state.dashboard || {};

  setText("kpiVisitas", resumo.visitasAgendadas ?? 0);
  setText("kpiFavoritos", resumo.imoveisFavoritos ?? 0);
  setText("kpiContratos", resumo.contratosAtivos ?? 0);
  setText("kpiUltimaAtividade", formatDate(resumo.ultimaAtividade));

  renderMiniList(
    document.getElementById("dashboardVisitas"),
    state.visitas.slice(0, 4),
    (visita) => `
      <div class="mini-item">
        <div class="info">
          <strong>${escapeHtml(visita.imovel || `Visita #${visita.id}`)}</strong>
          <span>${escapeHtml(formatDate(visita.data_visita))} · ${escapeHtml(formatTime(visita.horario))}</span>
        </div>
        ${getStatusBadge(visita.status)}
      </div>
    `,
    "Nenhuma visita agendada.",
  );

  renderMiniList(
    document.getElementById("dashboardFavoritos"),
    state.favoritos.slice(0, 4),
    (favorito) => `
      <div class="mini-item">
        <div class="info">
          <strong>${escapeHtml(favorito.titulo || `Imóvel #${favorito.imovel_id}`)}</strong>
          <span>${escapeHtml(buildAddress(favorito) || "Endereço não informado")}</span>
        </div>
        <span class="badge badge-amber">${escapeHtml(formatCurrency(favorito.valor))}</span>
      </div>
    `,
    "Nenhum imóvel favorito.",
  );
}

function renderVisitas(rows = state.visitas) {
  renderTextTable(
    document.getElementById("tableVisitas"),
    [
      { label: "Imóvel", render: (item) => escapeHtml(item.imovel || "-") },
      {
        label: "Endereço",
        render: (item) => escapeHtml(item.endereco || buildAddress(item) || "-"),
      },
      { label: "Data", render: (item) => escapeHtml(formatDate(item.data_visita)) },
      { label: "Horário", render: (item) => escapeHtml(formatTime(item.horario)) },
      { label: "Telefone", render: (item) => escapeHtml(item.telefone || "-") },
      { label: "Visitantes", render: (item) => escapeHtml(item.quantidade_pessoas || "1") },
      { label: "Status", render: (item) => getStatusBadge(item.status) },
      {
        label: "Ações",
        render: (item) => {
          const status = String(item.status || "").toLowerCase();
          const canCancel = ["pendente", "aceita", "aprovada"].includes(status);
          return `
            <div class="row-actions">
              <button class="view" data-visita-view="${item.id}" title="Ver visita"><i class="fa-solid fa-eye"></i></button>
              <button class="del" data-visita-cancel="${item.id}" ${canCancel ?"" : "disabled"} title="Cancelar visita"><i class="fa-solid fa-xmark"></i></button>
            </div>
          `;
        },
      },
    ],
    rows,
    "Nenhum dado disponível",
  );
}

function renderFavoritos() {
  const grid = document.getElementById("favoriteGrid");
  if (!grid) return;

  if (!state.favoritos.length) {
    grid.innerHTML = `
      <div class="empty-state favorite-placeholder">
        <i class="fa-solid fa-heart"></i>
        <strong>Nenhum dado disponível</strong>
        <span>Seus imóveis favoritos aparecerão aqui.</span>
      </div>
    `;
    return;
  }

  grid.innerHTML = state.favoritos
    .map(
      (item) => `
        <article class="favorite-card">
          ${
            item.imagem_principal_url
              ?`<img src="${escapeHtml(item.imagem_principal_url)}" alt="${escapeHtml(item.titulo)}" style="width:100%;height:156px;object-fit:cover;">`
              : `<div class="empty-state" style="min-height:156px;border:0;border-radius:0;"><i class="fa-solid fa-image"></i><strong>Sem imagem</strong></div>`
          }
          <div style="padding:16px;">
            <div class="cell-title">
              <strong>${escapeHtml(item.titulo || `Imóvel #${item.imovel_id}`)}</strong>
              <span>${escapeHtml(buildAddress(item) || "Endereço não informado")}</span>
            </div>
            <div class="divider" style="margin:14px 0;"></div>
            <div class="head-actions" style="justify-content:space-between;">
              <strong style="color:var(--navy-950);">${escapeHtml(formatCurrency(item.valor))}</strong>
              <div class="head-actions" style="gap:8px;">
                ${
                  item.contrato_id &&
                  contratoPermitePagamento({
                    status: item.contrato_status || item.status_contrato || "ativo",
                    valor: item.valor,
                  })
                    ? `<button class="btn btn-primary btn-sm" data-contrato-pay="${escapeHtml(item.contrato_id)}"><i class="fa-solid fa-credit-card"></i> Pagar</button>`
                    : ""
                }
                <button class="btn btn-danger-ghost btn-sm" data-favorito-remove="${item.id}">
                  <i class="fa-solid fa-heart-crack"></i> Remover
                </button>
              </div>
            </div>
          </div>
        </article>
      `,
    )
    .join("");
}

function renderContratos(rows = state.contratos) {
  renderTextTable(
    document.getElementById("tableContratos"),
    [
      { label: "Imóvel", render: (item) => escapeHtml(item.imovel || "-") },
      { label: "Proprietário", render: (item) => escapeHtml(item.proprietario || "-") },
      {
        label: "Valor",
        render: (item) =>
          escapeHtml(formatCurrency(item.valor ?? item.valor_aluguel ?? item.valor_mensal)),
      },
      { label: "Início", render: (item) => escapeHtml(formatDate(item.data_inicio)) },
      { label: "Término", render: (item) => escapeHtml(formatDate(item.data_fim)) },
      { label: "Status", render: (item) => getStatusBadge(item.status) },
      {
        label: "Ações",
        render: (item) => `
          <div class="row-actions">
            <button class="view" data-contrato-view="${item.id}" title="Ver contrato"><i class="fa-solid fa-eye"></i></button>
            ${
              contratoPermitePagamento(item)
                ?`<button class="pay" data-contrato-pay="${item.id}" title="Pagar contrato"><i class="fa-solid fa-credit-card"></i></button>`
                : ""
            }
            ${
              item.arquivo_url
                ?`<a href="${escapeHtml(item.arquivo_url)}" target="_blank" class="edit" title="Baixar PDF" style="width:33px;height:33px;border-radius:9px;display:flex;align-items:center;justify-content:center;background:var(--neutral-bg);color:var(--ink-600);"><i class="fa-solid fa-download"></i></a>`
                : ""
            }
          </div>
        `,
      },
    ],
    rows,
    "Nenhum dado disponível",
  );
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

function renderPagamentoAction(pagamento) {
  const status = normalizeFilterText(
    pagamento?.status_exibicao || pagamento?.status,
  );

  if (["approved", "pago", "aprovado"].includes(status)) {
    return `<button class="view" data-pagamento-view="${escapeHtml(pagamento.id)}" title="Ver detalhes"><i class="fa-solid fa-receipt"></i></button>`;
  }

  if (["in process", "in_process"].includes(status)) {
    return `<button class="edit" data-pagamento-status="${escapeHtml(pagamento.id)}" title="Consultar status"><i class="fa-solid fa-rotate"></i></button>`;
  }

  if (
    [
      "pending",
      "pendente",
      "overdue",
      "atrasado",
      "rejected",
      "rejeitado",
      "cancelled",
      "cancelado",
    ].includes(status)
  ) {
    return `
      <button class="pay" data-pagamento-pay="${escapeHtml(pagamento.id)}" title="Pagar mensalidade"><i class="fa-solid fa-credit-card"></i></button>
      <button class="edit" data-pagamento-status="${escapeHtml(pagamento.id)}" title="Consultar status"><i class="fa-solid fa-rotate"></i></button>
    `;
  }

  return `<button class="view" data-pagamento-view="${escapeHtml(pagamento.id)}" title="Ver detalhes"><i class="fa-solid fa-eye"></i></button>`;
}

function parseDateOnlyForGroup(value) {
  if (!value) return null;

  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;

  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function categorizarMensalidades(mensalidades) {
  const hoje = new Date();
  const hojeLocal = new Date(
    hoje.getFullYear(),
    hoje.getMonth(),
    hoje.getDate(),
  );
  const grupos = {
    abertas: [],
    atrasadas: [],
    futuras: [],
    pagas: [],
  };

  mensalidades.forEach((mensalidade) => {
    const status = normalizeFilterText(
      mensalidade.status_exibicao || mensalidade.status,
    );
    const vencimento = parseDateOnlyForGroup(mensalidade.vencimento);

    if (["approved", "pago", "aprovado"].includes(status)) {
      grupos.pagas.push(mensalidade);
      return;
    }

    if (status === "overdue" || (vencimento && vencimento < hojeLocal)) {
      grupos.atrasadas.push(mensalidade);
      return;
    }

    if (vencimento && vencimento > hojeLocal) {
      grupos.futuras.push(mensalidade);
      return;
    }

    grupos.abertas.push(mensalidade);
  });

  return grupos;
}

function renderFinanceiroLocatario(resumo) {
  const historico = Array.isArray(resumo.mensalidades)
    ? resumo.mensalidades
    : Array.isArray(resumo.historico)
      ? resumo.historico
      : [];
  const proximo = resumo.proximo_pagamento;

  return `
    <div class="kpi-grid finance-kpis">
      ${renderFinanceKpi("fa-calendar-day", "Próximo aluguel", proximo ? formatCurrency(proximo.valor_total ?? proximo.valor) : "-", "gold")}
      ${renderFinanceKpi("fa-clock", "Data de vencimento", proximo ? formatDate(proximo.vencimento) : "-", "blue")}
      ${renderFinanceKpi("fa-circle-check", "Total pago", formatCurrency(resumo.total_pago), "green")}
      ${renderFinanceKpi("fa-triangle-exclamation", "Pagamentos atrasados", resumo.pagamentos_atrasados || 0, "red")}
      ${renderFinanceKpi("fa-file-signature", "Contratos ativos", resumo.contratos_ativos || 0, "navy")}
    </div>
    <div class="finance-highlight" style="margin-bottom:22px;">
      <strong>Primeiro pagamento</strong>
      <p class="finance-note">
        A Comissão do Primeiro Pagamento é aplicada apenas uma vez por contrato.
        Ela não aumenta o aluguel pago pelo locatário; define a distribuição interna entre plataforma e proprietário.
      </p>
    </div>
    ${
      proximo
        ? `<div class="finance-payment-card" style="margin-bottom:22px;">
            <div class="finance-payment-card__top">
              <div>
                <h3>${escapeHtml(proximo.imovel || "Próximo pagamento")}</h3>
                <p>${escapeHtml(proximo.contrato_codigo || `Contrato #${proximo.contrato_id}`)} • ${escapeHtml(formatDate(proximo.vencimento))}</p>
              </div>
              ${getStatusBadge(proximo.status_exibicao || proximo.status)}
            </div>
            <div class="head-actions" style="justify-content:space-between;">
              <strong style="color:var(--navy-950);">${escapeHtml(formatCurrency(proximo.valor_total ?? proximo.valor))}</strong>
              <button class="btn btn-primary" data-pagamento-pay="${escapeHtml(proximo.id)}">
                <i class="fa-solid fa-credit-card"></i> Pagar mensalidade
              </button>
            </div>
          </div>`
        : `<div class="empty-state" style="margin-bottom:22px;"><i class="fa-solid fa-circle-check"></i><strong>Não há pagamentos pendentes no momento.</strong><span>Quando houver um vencimento, ele aparecerá aqui.</span></div>`
    }
    <div class="table-wrap">
      <div class="table-toolbar"><h3>Mensalidades em aberto</h3></div>
      <div class="table-scroll"><table id="tableMensalidadesAbertas"></table></div>
    </div>
    <div class="table-wrap" style="margin-top:22px;">
      <div class="table-toolbar"><h3>Mensalidades atrasadas</h3></div>
      <div class="table-scroll"><table id="tableMensalidadesAtrasadas"></table></div>
    </div>
    <div class="table-wrap" style="margin-top:22px;">
      <div class="table-toolbar"><h3>Mensalidades futuras</h3></div>
      <div class="table-scroll"><table id="tableMensalidadesFuturas"></table></div>
    </div>
    <div class="table-wrap" style="margin-top:22px;">
      <div class="table-toolbar"><h3>Mensalidades pagas</h3></div>
      <div class="table-scroll"><table id="tableMensalidadesPagas"></table></div>
    </div>
  `;
}

function renderTabelaFinanceira(tableId, rows, emptyMessage) {
  renderTextTable(
    document.getElementById(tableId),
    [
      { label: "Imóvel", render: (item) => escapeHtml(item.imovel || "-") },
      {
        label: "Contrato",
        render: (item) => escapeHtml(item.contrato_codigo || item.contrato_id || "-"),
      },
      {
        label: "Referencia",
        render: (item) => escapeHtml(item.referencia_mes || "-"),
      },
      {
        label: "Parcela",
        render: (item) => escapeHtml(item.numero_parcela || "-"),
      },
      {
        label: "Valor",
        render: (item) => escapeHtml(formatCurrency(item.valor_total ?? item.valor)),
      },
      {
        label: "Vencimento",
        render: (item) => escapeHtml(formatDate(item.vencimento)),
      },
      {
        label: "Status",
        render: (item) => getStatusBadge(item.status_exibicao || item.status),
      },
      {
        label: "Ação",
        render: (item) => `<div class="row-actions">${renderPagamentoAction(item)}</div>`,
      },
    ],
    rows,
    emptyMessage,
  );
}

function renderFinanceiro() {
  const resumo = state.financeiro || {};
  const content = document.getElementById("financeiroContent");

  if (!content) return;

  setText("financeiroTitle", "Financeiro do locatário");
  setText(
    "financeiroSubtitle",
    "Acompanhe vencimentos, pendências e histórico mensal dos seus contratos.",
  );
  content.innerHTML = renderFinanceiroLocatario(resumo);
  const mensalidades = Array.isArray(resumo.mensalidades)
    ? resumo.mensalidades
    : Array.isArray(resumo.historico)
      ? resumo.historico
      : [];
  const grupos = categorizarMensalidades(mensalidades);

  renderTabelaFinanceira(
    "tableMensalidadesAbertas",
    grupos.abertas,
    "Nao ha mensalidades em aberto.",
  );
  renderTabelaFinanceira(
    "tableMensalidadesAtrasadas",
    grupos.atrasadas,
    "Nao ha mensalidades atrasadas.",
  );
  renderTabelaFinanceira(
    "tableMensalidadesFuturas",
    grupos.futuras,
    "Nao ha mensalidades futuras.",
  );
  renderTabelaFinanceira(
    "tableMensalidadesPagas",
    grupos.pagas,
    "Nao ha mensalidades pagas.",
  );
}

function renderStars(nota) {
  const value = Number(nota || 0);
  return [1, 2, 3, 4, 5].map((star) => (value >= star ?"★" : "☆")).join(" ");
}

function renderAvaliacoes() {
  const target = document.getElementById("reviewsList");
  if (!target) return;

  if (!state.avaliacoes.length) {
    target.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-star"></i>
        <strong>Nenhuma avaliação enviada</strong>
        <span>Quando você avaliar um proprietário, ela aparecerá aqui.</span>
      </div>
    `;
    return;
  }

  target.innerHTML = state.avaliacoes
    .map(
      (avaliacao) => `
        <article class="review-card">
          <div>
            <strong>${escapeHtml(avaliacao.proprietario_nome || "Proprietário")}</strong>
            <span>${escapeHtml(avaliacao.imovel_titulo || "Imóvel")}</span>
          </div>
          <div class="review-card__rating" aria-label="${escapeHtml(String(avaliacao.nota))} de 5">
            ${escapeHtml(renderStars(avaliacao.nota))}
            <b>${escapeHtml(String(avaliacao.nota))}/5</b>
          </div>
          ${
            avaliacao.comentario
              ?`<p>${escapeHtml(avaliacao.comentario)}</p>`
              : `<p class="muted">Sem comentário.</p>`
          }
          <time>${escapeHtml(formatDateTime(avaliacao.criado_em))}</time>
        </article>
      `,
    )
    .join("");
}

function buildInitialsAvatar(name) {
  const initials =
    String(name || "PC")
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

  return `data:image/svg+xml;charset=UTF-8,${svg}`;
}

function renderProfile() {
  const perfil = state.perfil || {};
  const name = perfil.nome || "Locatário autenticado";
  const email = perfil.email || "-";
  const avatarUrl = perfil.foto_perfil || perfil.foto_url || buildInitialsAvatar(name);
  const roleLabel = "Locatário";

  document.querySelectorAll(".profile-trigger .avatar, #perfilAvatarPreview").forEach((img) => {
    img.src = avatarUrl;
    img.alt = name;
  });

  const metaName = document.querySelector(".profile-meta strong");
  if (metaName) metaName.textContent = name;
  const metaRole = document.querySelector(".profile-meta span");
  if (metaRole) metaRole.textContent = roleLabel;
  const brandRole = document.querySelector(".brand-text span");
  if (brandRole) brandRole.textContent = `Painel ${roleLabel}`;
  const dashboardTitle = document.querySelector("#page-dashboard h1");
  if (dashboardTitle) dashboardTitle.textContent = "Dashboard do locatário";
  const dashboardSubtitle = document.querySelector("#page-dashboard .sub");
  if (dashboardSubtitle) {
    dashboardSubtitle.textContent =
      "Acompanhe seus contratos, vencimentos, pagamentos e histórico de locação.";
  }

  setText("perfilNomeDisplay", name);
  setText("perfilEmailDisplay", email);

  setValue("perfilNome", perfil.nome);
  setValue("perfilEmail", perfil.email);
  setValue("perfilTelefone", perfil.telefone);
  setValue("perfilCpf", perfil.cpf);
}

function setValue(id, value) {
  const element = document.getElementById(id);
  if (element) element.value = value || "";
}

function renderDropdownPlaceholders() {
  const placeholder = `
    <div class="dropdown-item">
      <div class="dot-ico" style="background: var(--neutral-bg); color: var(--ink-600);">
        <i class="fa-solid fa-circle-info"></i>
      </div>
      <div><p>Nenhum dado disponível.</p><time>-</time></div>
    </div>
  `;

  const notifList = document.getElementById("notifList");
  const msgList = document.getElementById("msgList");
  if (notifList) notifList.innerHTML = placeholder;
  if (msgList) msgList.innerHTML = placeholder;
}

function ensurePasswordForm() {
  if (document.getElementById("formAlterarSenha")) return;

  const formPerfil = document.getElementById("formPerfil");
  if (!formPerfil) return;

  formPerfil.insertAdjacentHTML(
    "afterend",
    `
      <div class="divider"></div>
      <h3 style="font-family: var(--font-body); font-size: 16px; margin-bottom: 18px;">Alterar senha</h3>
      <form id="formAlterarSenha">
        <div class="field-row">
          <div class="field">
            <label>Senha atual</label>
            <input id="senhaAtual" type="password" required />
          </div>
          <div class="field">
            <label>Nova senha</label>
            <input id="novaSenha" type="password" required />
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label>Confirmar nova senha</label>
            <input id="confirmarNovaSenha" type="password" required />
          </div>
        </div>
        <div class="head-actions">
          <button type="submit" class="btn btn-outline">
            <i class="fa-solid fa-lock"></i> Atualizar senha
          </button>
        </div>
      </form>
    `,
  );
}

function ensureConfiguracoesFields() {
  const panel = document.getElementById("conf-notif");
  if (panel && !document.getElementById("configWhatsappRow")) {
    const divider = panel.querySelector(".divider");
    const row = document.createElement("div");
    row.className = "toggle-row";
    row.id = "configWhatsappRow";
    row.innerHTML = `
      <div>
        <strong>Notificações por WhatsApp</strong>
        <span>Receber lembretes de visitas e contratos pelo WhatsApp.</span>
      </div>
      <div class="switch" data-switch></div>
    `;

    panel.insertBefore(row, divider);
  }

  const securityPanel = document.getElementById("conf-seguranca");
  if (securityPanel && !document.getElementById("saveSecurityPrefs")) {
    securityPanel.insertAdjacentHTML(
      "beforeend",
      `
        <div class="head-actions" style="margin-top: 16px;">
          <button class="btn btn-primary" id="saveSecurityPrefs">
            <i class="fa-solid fa-check"></i> Salvar segurança
          </button>
        </div>
      `,
    );
  }
}

function renderConfiguracoes() {
  const conf = state.configuracoes || {};

  setSwitch("conf-notif", 0, conf.notificacoes);
  setSwitch("conf-notif", 1, conf.email);
  setSwitch("conf-notif", 2, conf.email);
  setSwitch("conf-notif", 3, conf.whatsapp);
  setSwitch("conf-seguranca", 0, conf.email);
  setSwitch("conf-seguranca", 1, conf.autenticacao_duas_etapas);
  document
    .getElementById("privacyMarketingSwitch")
    ?.classList.toggle("on", Boolean(conf.marketing));
}

function setSwitch(panelId, index, value) {
  const sw = document
    .getElementById(panelId)
    ?.querySelectorAll("[data-switch]")[index];

  if (!sw) return;
  sw.classList.toggle("on", Boolean(value));
}

function collectConfiguracoes() {
  const notifSwitches =
    document.getElementById("conf-notif")?.querySelectorAll("[data-switch]") || [];
  const securitySwitches =
    document.getElementById("conf-seguranca")?.querySelectorAll("[data-switch]") || [];

  return {
    notificacoes: Boolean(notifSwitches[0]?.classList.contains("on")),
    whatsapp: Boolean(notifSwitches[3]?.classList.contains("on")),
    email: Boolean(
      notifSwitches[1]?.classList.contains("on") ||
        notifSwitches[2]?.classList.contains("on") ||
        securitySwitches[0]?.classList.contains("on"),
    ),
    autenticacao_duas_etapas: Boolean(securitySwitches[1]?.classList.contains("on")),
    marketing: Boolean(
      document.getElementById("privacyMarketingSwitch")?.classList.contains("on"),
    ),
  };
}

function goToPage(pageKey) {
  document.querySelectorAll(".page").forEach((page) => page.classList.remove("active"));
  document.getElementById(`page-${pageKey}`)?.classList.add("active");

  document
    .querySelectorAll(".nav-item[data-page]")
    .forEach((item) => item.classList.toggle("active", item.dataset.page === pageKey));

  document.getElementById("sidebar")?.classList.remove("mobile-open");
  document.getElementById("sidebarBackdrop")?.classList.remove("show");
}

function openModal(title, bodyHtml, footerHtml = "") {
  if (!modalOverlay || !modalBox) return;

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
  modalOverlay?.classList.remove("open");
}

function showVisitaDetails(id) {
  const visita = state.visitas.find((item) => String(item.id) === String(id));
  if (!visita) return;

  openModal(
    visita.imovel || `Visita #${id}`,
    `
      <div class="detail-grid">
        <div class="detail-item"><span>Endereço</span><strong>${escapeHtml(visita.endereco || "-")}</strong></div>
        <div class="detail-item"><span>Data</span><strong>${escapeHtml(formatDate(visita.data_visita))}</strong></div>
        <div class="detail-item"><span>Horário</span><strong>${escapeHtml(formatTime(visita.horario))}</strong></div>
        <div class="detail-item"><span>Status</span><strong>${escapeHtml(visita.status || "-")}</strong></div>
        <div class="detail-item"><span>Telefone</span><strong>${escapeHtml(visita.telefone || "-")}</strong></div>
        <div class="detail-item"><span>Visitantes</span><strong>${escapeHtml(visita.quantidade_pessoas || "1")}</strong></div>
        <div class="detail-item"><span>Observacoes</span><strong>${escapeHtml(visita.observacoes || "-")}</strong></div>
      </div>
    `,
    `<button class="btn btn-primary" data-close-modal>Fechar</button>`,
  );
}

async function showContratoDetails(id) {
  const contrato = await apiRequest(`/contratos/${id}`);

  openModal(
    contrato.codigo || `Contrato #${id}`,
    `
      <div class="detail-grid">
        <div class="detail-item"><span>Imóvel</span><strong>${escapeHtml(contrato.imovel || "-")}</strong></div>
        <div class="detail-item"><span>Proprietário</span><strong>${escapeHtml(contrato.proprietario || "-")}</strong></div>
        <div class="detail-item"><span>Valor</span><strong>${escapeHtml(formatCurrency(contrato.valor))}</strong></div>
        <div class="detail-item"><span>Início</span><strong>${escapeHtml(formatDate(contrato.data_inicio))}</strong></div>
        <div class="detail-item"><span>Término</span><strong>${escapeHtml(formatDate(contrato.data_fim))}</strong></div>
        <div class="detail-item"><span>Status</span><strong>${escapeHtml(contrato.status || "-")}</strong></div>
      </div>
    `,
    `
      ${
        contratoPermitePagamento(contrato)
          ?`<button class="btn btn-primary" data-contrato-pay="${contrato.id}"><i class="fa-solid fa-credit-card"></i> Pagar contrato</button>`
          : ""
      }
      ${
        contrato.arquivo_url
          ?`<a class="btn btn-gold" href="${escapeHtml(contrato.arquivo_url)}" target="_blank"><i class="fa-solid fa-download"></i> Baixar PDF</a>`
          : ""
      }
      <button class="btn btn-outline" data-close-modal>Fechar</button>
    `,
  );
}

async function showPagamentoDetails(id) {
  const response = await apiRequest(`/pagamentos/${id}`);
  const pagamento = response?.pagamento || response;

  openModal(
    `Pagamento #${escapeHtml(pagamento.id || id)}`,
    `
      <div class="detail-grid">
        <div class="detail-item"><span>Imóvel</span><strong>${escapeHtml(pagamento.imovel || "-")}</strong></div>
        <div class="detail-item"><span>Contrato</span><strong>${escapeHtml(pagamento.contrato_codigo || pagamento.contrato_id || "-")}</strong></div>
        <div class="detail-item"><span>Referência</span><strong>${escapeHtml(pagamento.referencia_mes || "-")}</strong></div>
        <div class="detail-item"><span>Parcela</span><strong>${escapeHtml(pagamento.numero_parcela || "-")}</strong></div>
        <div class="detail-item"><span>Valor</span><strong>${escapeHtml(formatCurrency(pagamento.valor_total ?? pagamento.valor))}</strong></div>
        <div class="detail-item"><span>Status</span><strong>${getStatusBadge(pagamento.status_exibicao || pagamento.status)}</strong></div>
        <div class="detail-item"><span>Forma</span><strong>${escapeHtml(pagamento.forma_pagamento || pagamento.metodo || "-")}</strong></div>
        <div class="detail-item"><span>Pago em</span><strong>${escapeHtml(formatDateTime(pagamento.pago_em))}</strong></div>
      </div>
    `,
    `<button class="btn btn-outline" data-close-modal>Fechar</button>`,
  );
}

async function consultarStatusPagamento(id, button = null) {
  const originalHtml = button?.innerHTML;

  if (button) {
    button.disabled = true;
    button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
  }

  try {
    const resultado = await apiRequest(`/pagamentos/${id}/status`);
    showToast(
      "success",
      "Status consultado",
      `Pagamento ${resultado.pagamento_id}: ${resultado.status || "sem status"}.`,
    );
    await loadFinanceiro();
    await loadContratos();
  } finally {
    if (button) {
      button.disabled = false;
      button.innerHTML = originalHtml;
    }
  }
}

function applyCurrentFilters() {
  const term = document.getElementById("globalSearch")?.value.trim().toLowerCase() || "";
  const pageId = document.querySelector(".page.active")?.id || "";

  const contains = (values) =>
    !term ||
    values.some((value) => String(value || "").toLowerCase().includes(term));

  if (pageId === "page-minhas-visitas") {
    const label = getActiveChipLabel(
      document.querySelector("#page-minhas-visitas [data-filter-group]"),
    );
    renderVisitas(
      state.visitas.filter((item) =>
        visitaPassaFiltro(item, label) &&
        contains([item.imovel, item.endereco, item.data_visita, item.status]),
      ),
    );
  }

  if (pageId === "page-contratos") {
    const label = getActiveChipLabel(
      document.querySelector("#page-contratos [data-filter-group]"),
    );
    renderContratos(
      state.contratos.filter((item) =>
        contratoPassaFiltro(item, label) &&
        contains([item.codigo, item.imovel, item.proprietario, item.status]),
      ),
    );
  }

  if (pageId === "page-favoritos") {
    const label = getActiveChipLabel(
      document.querySelector("#page-favoritos [data-filter-group]"),
    );
    let filtered = state.favoritos.filter(
      (item) =>
        favoritoPassaFiltro(item, label) &&
        contains([item.titulo, item.endereco, item.bairro, item.cidade, item.tipo]),
    );

    if (label === "menor valor") {
      filtered = [...filtered].sort(
        (a, b) => Number(a.valor || 0) - Number(b.valor || 0),
      );
    }

    renderFavoritosFiltrados(filtered);
  }

  if (pageId === "page-avaliacoes") {
    const filtered = state.avaliacoes.filter((item) =>
      contains([item.proprietario_nome, item.imovel_titulo, item.comentario, item.nota]),
    );
    const original = state.avaliacoes;
    state.avaliacoes = filtered;
    renderAvaliacoes();
    state.avaliacoes = original;
  }

  if (pageId === "page-financeiro") {
    renderFinanceiro();
  }
}

function applySearch() {
  applyCurrentFilters();
}

function setupNavigation() {
  document.querySelectorAll(".nav-item[data-page] > .nav-link").forEach((link) => {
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
}

function setupDropdowns() {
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
    document.querySelectorAll(".dropdown").forEach((item) => item.classList.remove("open"));
  });
}

function setupSettings() {
  document.querySelectorAll(".settings-nav button").forEach((button) => {
    button.addEventListener("click", () => {
      const grid = button.closest(".settings-grid");
      grid?.querySelectorAll(".settings-nav button").forEach((item) => item.classList.remove("active"));
      grid?.querySelectorAll(".settings-panel").forEach((panel) => panel.classList.remove("active"));
      button.classList.add("active");
      document.getElementById(button.dataset.settings)?.classList.add("active");
    });
  });

  document.querySelectorAll("[data-switch]").forEach((item) => {
    item.addEventListener("click", () => item.classList.toggle("on"));
  });

  document.getElementById("saveNotifications")?.addEventListener("click", salvarConfiguracoes);
  document.getElementById("saveSecurityPrefs")?.addEventListener("click", salvarConfiguracoes);
  document.getElementById("savePrivacyPrefs")?.addEventListener("click", salvarConfiguracoes);
  document
    .getElementById("btnExportarDados")
    ?.addEventListener("click", (event) => baixarMeusDados(event.currentTarget));
  document
    .getElementById("btnExcluirConta")
    ?.addEventListener("click", abrirConfirmacaoExclusaoConta);
  document.getElementById("saveSearchPrefs")?.addEventListener("click", () => {
    showToast("success", "Busca salva", "Preferências de busca salvas visualmente.");
  });
}

function setupForms() {
  ensurePasswordForm();
  document.getElementById("formPerfil")?.addEventListener("submit", async (event) => {
    try {
      await salvarPerfil(event);
    } catch (error) {
      showToast("error", "Perfil", error.message);
    }
  });

  document.getElementById("formAlterarSenha")?.addEventListener("submit", async (event) => {
    try {
      await alterarSenha(event);
    } catch (error) {
      showToast("error", "Senha", error.message);
    }
  });

  document
    .getElementById("perfilAvatarInput")
    ?.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];

      if (!file) return;

      try {
        await uploadFotoPerfil(file);
        event.target.value = "";
      } catch (error) {
        showToast("error", "Foto de perfil", error.message);
      }
    });
}

function setupFilters() {
  document.querySelectorAll("[data-filter-group] .chip").forEach((button) => {
    button.addEventListener("click", () => {
      const group = button.closest("[data-filter-group]");
      group?.querySelectorAll(".chip").forEach((chip) => chip.classList.remove("active"));
      button.classList.add("active");
      applyCurrentFilters();
    });
  });

  document.getElementById("globalSearch")?.addEventListener("input", applySearch);
}

function setupActions() {
  document.addEventListener("click", async (event) => {
    const visitaView = event.target.closest("[data-visita-view]");
    const visitaCancel = event.target.closest("[data-visita-cancel]");
    const favoritoRemove = event.target.closest("[data-favorito-remove]");
    const contratoView = event.target.closest("[data-contrato-view]");
    const contratoPay = event.target.closest("[data-contrato-pay]");
    const pagamentoPay = event.target.closest("[data-pagamento-pay]");
    const pagamentoView = event.target.closest("[data-pagamento-view]");
    const pagamentoStatus = event.target.closest("[data-pagamento-status]");

    try {
      if (visitaView) {
        event.preventDefault();
        showVisitaDetails(visitaView.dataset.visitaView);
      }

      if (visitaCancel) {
        event.preventDefault();
        await cancelarVisita(visitaCancel.dataset.visitaCancel);
      }

      if (favoritoRemove) {
        event.preventDefault();
        await removerFavorito(favoritoRemove.dataset.favoritoRemove);
      }

      if (contratoView) {
        event.preventDefault();
        await showContratoDetails(contratoView.dataset.contratoView);
      }

      if (contratoPay) {
        event.preventDefault();
        await iniciarPagamentoContrato(contratoPay.dataset.contratoPay, contratoPay);
      }

      if (pagamentoPay) {
        event.preventDefault();
        await iniciarPagamentoMensalidade(
          pagamentoPay.dataset.pagamentoPay,
          pagamentoPay,
        );
      }

      if (pagamentoView) {
        event.preventDefault();
        await showPagamentoDetails(pagamentoView.dataset.pagamentoView);
      }

      if (pagamentoStatus) {
        event.preventDefault();
        await consultarStatusPagamento(
          pagamentoStatus.dataset.pagamentoStatus,
          pagamentoStatus,
        );
      }
    } catch (error) {
      showToast("error", "Operação não concluída", error.message);
    }
  });

  modalOverlay?.addEventListener("click", (event) => {
    if (event.target === modalOverlay) closeModal();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeModal();
  });
}

async function refreshDashboardData() {
  showLoadingState();

  try {
    await Promise.all([loadVisitas(), loadFavoritos(), loadContratos()]);
    await loadAvaliacoes();
    await loadFinanceiro();
    await loadDashboard();
  } catch (error) {
    showToast("error", "Carregamento", error.message);
  } finally {
    hideLoadingState();
  }
}

async function init() {
  if (!ensureAuthenticated()) return;

  setupNavigation();
  setupDropdowns();
  ensureConfiguracoesFields();
  setupSettings();
  setupForms();
  setupFilters();
  setupActions();
  renderDropdownPlaceholders();

  showLoadingState();

  try {
    await loadPerfil();
    await Promise.all([
      loadConfiguracoes(),
      loadVisitas(),
      loadFavoritos(),
      loadContratos(),
      loadAvaliacoes(),
      loadFinanceiro(),
    ]);
    await loadDashboard();
  } catch (error) {
    showToast("error", "Carregamento", error.message);
  } finally {
    hideLoadingState();
  }
}

window.showToast = showToast;
window.loadDashboard = loadDashboard;
window.loadVisitas = loadVisitas;
window.loadFavoritos = loadFavoritos;
window.loadContratos = loadContratos;
window.loadAvaliacoes = loadAvaliacoes;
window.loadPerfil = loadPerfil;
window.salvarPerfil = salvarPerfil;
window.uploadFotoPerfil = uploadFotoPerfil;
window.cancelarVisita = cancelarVisita;
window.adicionarFavorito = adicionarFavorito;
window.removerFavorito = removerFavorito;
window.alterarSenha = alterarSenha;

window.addEventListener("load", init);
