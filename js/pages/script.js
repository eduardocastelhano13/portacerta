const API_URL = window.PortaCertaConfig.API_URL;
const resolvePath = window.PortaCertaConfig.resolvePath;
const publicErrorMessage = window.PortaCertaConfig.getPublicErrorMessage;

const state = {
  activeMode: "alugar",
  lastQuery: null,
  allImoveis: [],
  isScheduling: false,
  imoveisLoaded: false,
  imoveisLoadingPromise: null,
  searchRequestId: 0,
};

const DEBUG_IMOVEIS_PUBLICOS = true;

function logImoveisPublicos(etapa, dados = {}) {
  if (!DEBUG_IMOVEIS_PUBLICOS) return;
  console.info(`[Porta Certa imóveis] ${etapa}`, dados);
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

function getUserProfile() {
  return String(getStoredUser()?.perfil || "")
    .trim()
    .toLowerCase();
}

function getDashboardPath(perfil = getUserProfile()) {
  if (perfil === "admin") return resolvePath("pages/dashboard-admin/index.html");
  if (perfil === "proprietario") {
    return resolvePath("pages/dashboard-proprietario/index.html");
  }
  if (perfil === "locatario") return resolvePath("pages/dashboard-locatario/index.html");
  return resolvePath("pages/dashboard-locatario/index.html");
}

function canScheduleVisit() {
  const perfil = getUserProfile();
  return perfil === "locatario";
}

async function apiRequest(endpoint, options = {}) {
  const { isForm = false, skipAuth = false, ...requestOptions } = options;
  const headers = { ...(requestOptions.headers || {}) };
  const token = getToken();

  if (!isForm) {
    headers["Content-Type"] = "application/json";
  }

  if (token && !skipAuth) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${API_URL}/api${endpoint}`, {
      ...requestOptions,
      headers,
    });
  } catch (error) {
    error.endpoint = endpoint;
    throw error;
  }

  let payload = null;

  try {
    payload = await response.json();
  } catch (error) {
    payload = null;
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
    error.endpoint = endpoint;
    throw error;
  }

  if (payload?.sucesso === false || payload?.success === false) {
    const error = new Error(
      publicErrorMessage(payload, "Nao foi possivel concluir sua solicitacao."),
    );
    error.status = response.status;
    error.payload = payload;
    error.endpoint = endpoint;
    throw error;
  }

  return payload;
}

function extractRecords(response, key) {
  if (Array.isArray(response)) return response;
  if (!response || typeof response !== "object") return [];

  const possibleKeys = [
    key,
    "imoveis",
    "dados",
    "data",
    "items",
    "rows",
    "resultado",
  ].filter(Boolean);
  const foundKey = possibleKeys.find((item) => Array.isArray(response[item]));

  if (foundKey) return response[foundKey];

  for (const item of possibleKeys) {
    if (response[item] && typeof response[item] === "object") {
      const nestedRecords = extractRecords(response[item], key);
      if (nestedRecords.length) return nestedRecords;
    }
  }

  return [];
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

function normalizeImageUrl(value) {
  const rawUrl = String(value || "").trim();

  if (!rawUrl) return null;

  const url = rawUrl.replace(/\\/g, "/");
  const apiOrigin = new URL(API_URL).origin;

  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/uploads/")) return `${apiOrigin}${url}`;
  if (url.startsWith("uploads/")) return `${apiOrigin}/${url}`;
  if (url.startsWith("/")) return url;

  return null;
}

function normalizeImovel(imovel) {
  return {
    ...imovel,
    id: imovel.id,
    titulo: imovel.titulo,
    descricao: imovel.descricao,
    finalidade: imovel.finalidade,
    tipo: imovel.tipo,
    valor: Number(imovel.valor || 0),
    quartos: Number(imovel.quartos || 0),
    banheiros: Number(imovel.banheiros || 0),
    vagas: Number(imovel.vagas || 0),
    area: Number(imovel.area || 0),
    bairro: imovel.bairro,
    cidade: imovel.cidade,
    endereco: imovel.endereco,
    estado: imovel.estado,
    status: imovel.status,
    proprietario_id: imovel.proprietario_id,
    imagem_principal_url: normalizeImageUrl(
      imovel.imagem_principal_url ||
        imovel.imagem_url ||
        imovel.url ||
        imovel.caminho,
    ),
  };
}

function formatCurrency(value) {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function ensureToastStack() {
  let stack = document.getElementById("homeToastStack");

  if (!stack) {
    stack = document.createElement("div");
    stack.id = "homeToastStack";
    stack.className = "home-toast-stack";
    document.body.appendChild(stack);
  }

  return stack;
}

function showMessage(type, title, message) {
  const stack = ensureToastStack();
  const safeMessage = publicErrorMessage(message);
  const toast = document.createElement("div");
  toast.className = `home-toast home-toast--${type}`;
  toast.innerHTML = `
    <i class="fa-solid ${type === "success" ? "fa-circle-check" : type === "error" ? "fa-circle-xmark" : "fa-circle-info"}"></i>
    <div>
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(safeMessage)}</span>
    </div>
    <button type="button" aria-label="Fechar mensagem"><i class="fa-solid fa-xmark"></i></button>
  `;

  stack.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add("is-visible"));

  const remove = () => {
    toast.classList.remove("is-visible");
    window.setTimeout(() => toast.remove(), 250);
  };

  toast.querySelector("button")?.addEventListener("click", remove);
  window.setTimeout(remove, 4500);
}

function setButtonLoading(button, loading, loadingText = "Carregando...") {
  if (!button) return;

  if (loading) {
    button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${escapeHtml(loadingText)}`;
    return;
  }

  button.disabled = false;
  if (button.dataset.originalHtml) {
    button.innerHTML = button.dataset.originalHtml;
    delete button.dataset.originalHtml;
  }
}

function redirectToLogin() {
  localStorage.setItem("portaCerta_redirectAfterLogin", window.location.href);
  window.location.href = resolvePath("pages/login/index.html");
}

function goToAnnounce() {
  const perfil = getUserProfile();

  if (perfil === "admin") {
    window.location.href =
      resolvePath("pages/dashboard-admin/index.html?page=imoveis&action=novo-imovel");
    return;
  }

  if (perfil === "proprietario") {
    window.location.href = resolvePath("pages/dashboard-proprietario/index.html");
    return;
  }

  if (!getToken()) {
    window.location.href = resolvePath("pages/cadastro/index.html");
    return;
  }

  showMessage(
    "info",
    "Conta de proprietário ou admin necessária",
    "Para anunciar um imóvel, acesse com uma conta de proprietário ou administrador.",
  );
}

function findScheduleButton(imovelId) {
  return [...document.querySelectorAll("[data-schedule-id]")].find(
    (button) => String(button.dataset.scheduleId) === String(imovelId),
  );
}

function verImovel(id) {
  window.location.href = resolvePath(
    `pages/imovel/index.html?id=${encodeURIComponent(id)}`,
  );
}

async function agendarVisita(imovelId, triggerButton = null) {
  const token = getToken();

  if (!token) {
    showMessage(
      "info",
      "Login necessario",
      "Entre na sua conta para agendar uma visita.",
    );
    window.setTimeout(redirectToLogin, 900);
    return;
  }

  if (!canScheduleVisit()) {
    showMessage(
      "error",
      "Perfil nao permitido",
      "Use uma conta de locatario para agendar visitas.",
    );
    return;
  }

  if (state.isScheduling) return;
  state.isScheduling = true;

  const button = triggerButton || findScheduleButton(imovelId);

  setButtonLoading(button, true, "Agendando...");

  try {
    await apiRequest("/visitas", {
      method: "POST",
      body: JSON.stringify({
        imovel_id: Number(imovelId),
        data: todayISO(),
        hora: "14:00",
      }),
    });

    showMessage(
      "success",
      "Visita agendada",
      "Solicitacao enviada para o proprietario. Horario sugerido: 14:00.",
    );
  } catch (error) {
    if (error.status === 401) {
      showMessage(
        "info",
        "Login necessario",
        "Entre novamente para continuar.",
      );
      window.setTimeout(redirectToLogin, 900);
      return;
    }

    showMessage("error", "Nao foi possivel agendar", error.message);
  } finally {
    state.isScheduling = false;
    setButtonLoading(button, false);
  }
}

window.verImovel = verImovel;
window.agendarVisita = agendarVisita;

document.addEventListener("DOMContentLoaded", () => {
  const doorReveal = document.getElementById("doorReveal");
  const navbar = document.getElementById("navbar");
  const burger = document.getElementById("navbarBurger");
  const mobileMenu = document.getElementById("navbarMobile");
  const tabs = document.querySelectorAll(".search-tab");
  const searchForm = document.getElementById("searchForm");
  const searchSubmit = searchForm?.querySelector(".search-bar__submit");
  const resultsSection = document.getElementById("resultsSection");
  const resultsLoading = document.getElementById("resultsLoading");
  const resultsError = document.getElementById("resultsError");
  const resultsErrorMessage = document.getElementById("resultsErrorMessage");
  const resultsEmpty = document.getElementById("resultsEmpty");
  const resultsGrid = document.getElementById("resultsGrid");
  const resultsTitle = document.getElementById("resultsTitle");
  const resultsClose = document.getElementById("resultsClose");
  const resultsRetry = document.getElementById("resultsRetry");
  const selectTipo = document.getElementById("fType");

  if (doorReveal) {
    window.setTimeout(() => {
      doorReveal.style.display = "none";
    }, 1600);
  }

  const onScroll = () => {
    if (window.scrollY > 40) navbar?.classList.add("is-scrolled");
    else navbar?.classList.remove("is-scrolled");
  };

  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  burger?.addEventListener("click", () => {
    const isOpen = mobileMenu?.classList.toggle("is-open");
    burger.setAttribute("aria-expanded", String(Boolean(isOpen)));
  });

  mobileMenu?.querySelectorAll(".navbar__link").forEach((link) => {
    link.addEventListener("click", () => {
      mobileMenu.classList.remove("is-open");
      burger?.setAttribute("aria-expanded", "false");
    });
  });

  function executeHomeAction(action, event) {
    const normalizedAction = normalizeText(action);

    if (normalizedAction.includes("alugar")) {
      event?.preventDefault();
      state.activeMode = "alugar";
      tabs.forEach((item) => item.classList.add("search-tab--active"));
      searchForm?.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("fLocation")?.focus({ preventScroll: true });
      return;
    }

    if (normalizedAction.includes("imoveis")) {
      event?.preventDefault();
      state.lastQuery = {
        mode: "todos",
        location: "",
        type: "",
        price: "",
        rooms: "",
      };
      runSearch(state.lastQuery);
      return;
    }

    if (normalizedAction.includes("sobre")) {
      event?.preventDefault();
      document
        .getElementById("hero")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    if (normalizedAction.includes("ajuda")) {
      event?.preventDefault();
      window.location.href = resolvePath("pages/ajuda/index.html");
      return;
    }

    if (normalizedAction.includes("anunciar")) {
      event?.preventDefault();
      goToAnnounce();
    }
  }

  document
    .querySelectorAll("[data-home-action], #announcePill")
    .forEach((element) => {
      element.addEventListener("click", (event) => {
        const action =
          element.dataset.homeAction || element.textContent || element.href;
        executeHomeAction(action, event);
      });
    });

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((item) => item.classList.remove("search-tab--active"));
      tab.classList.add("search-tab--active");
      state.activeMode = tab.dataset.tab || "alugar";
    });
  });

  function setResultsState(nextState) {
    if (!resultsLoading || !resultsError || !resultsEmpty || !resultsGrid)
      return;

    const states = {
      loading: resultsLoading,
      error: resultsError,
      empty: resultsEmpty,
      success: resultsGrid,
    };

    Object.entries(states).forEach(([stateName, element]) => {
      const isActive = stateName === nextState;

      element.hidden = !isActive;
      element.style.display = isActive ? "" : "none";
    });

    if (nextState !== "success") {
      resultsGrid.innerHTML = "";
    }
  }

  function updateTipos() {
    if (!selectTipo) return;

    const valorAtual = selectTipo.value;
    const tipos = [
      ...new Set(state.allImoveis.map((item) => item.tipo).filter(Boolean)),
    ].sort((a, b) => String(a).localeCompare(String(b), "pt-BR"));

    selectTipo.innerHTML = '<option value="">Selecione</option>';

    tipos.forEach((tipo) => {
      const option = document.createElement("option");
      option.value = tipo;
      option.textContent = tipo;
      selectTipo.appendChild(option);
    });

    if (valorAtual) selectTipo.value = valorAtual;
  }

  function renderResults(imoveis) {
    logImoveisPublicos("container encontrado", {
      encontrado: Boolean(resultsGrid),
      id: resultsGrid?.id || null,
    });

    if (!resultsGrid) return;

    resultsGrid.innerHTML = "";

    imoveis.forEach((imovel) => {
      const card = document.createElement("article");
      card.className = "property-card";
      const location = [imovel.bairro, imovel.cidade]
        .filter(Boolean)
        .join(", ");
      const imagePlaceholder = '<i class="fa-solid fa-image"></i>';
      const imageHtml = imovel.imagem_principal_url
        ? `<img src="${escapeHtml(imovel.imagem_principal_url)}" alt="${escapeHtml(imovel.titulo || "Imovel")}" data-property-image />`
        : imagePlaceholder;
      const isAluguel = normalizeText(imovel.finalidade).includes("alugu");
      const precoSufixo = isAluguel ? "/mes" : "";

      card.innerHTML = `
        <div class="property-card__image">${imageHtml}</div>
        <div class="property-card__body">
          <div class="property-card__price">${formatCurrency(imovel.valor)}${precoSufixo}</div>
          <div class="property-card__title">${escapeHtml(imovel.titulo || "Imovel disponivel")}</div>
          <div class="property-card__location">${escapeHtml(location || "Localizacao nao informada")}</div>
          <div class="property-card__meta">
            ${imovel.quartos ? `<span><i class="fa-solid fa-bed"></i> ${escapeHtml(imovel.quartos)}</span>` : ""}
            ${imovel.banheiros ? `<span><i class="fa-solid fa-shower"></i> ${escapeHtml(imovel.banheiros)}</span>` : ""}
            ${imovel.tipo ? `<span><i class="fa-solid fa-house"></i> ${escapeHtml(imovel.tipo)}</span>` : ""}
          </div>
          <div class="property-card__actions">
            <button type="button" class="btn btn--outline-navy property-card__action" data-view-id="${escapeHtml(imovel.id)}">
              <i class="fa-regular fa-eye"></i> Ver detalhes
            </button>
            <button type="button" class="btn btn--gold property-card__action" data-schedule-id="${escapeHtml(imovel.id)}">
              <i class="fa-regular fa-calendar-check"></i> Agendar visita
            </button>
          </div>
        </div>
      `;

      resultsGrid.appendChild(card);
      logImoveisPublicos("card criado", {
        id: imovel.id,
        titulo: imovel.titulo,
        status: imovel.status,
        finalidade: imovel.finalidade,
      });
    });

    resultsGrid.querySelectorAll("[data-property-image]").forEach((image) => {
      image.addEventListener("error", () => {
        const wrapper = image.closest(".property-card__image");
        if (wrapper) wrapper.innerHTML = '<i class="fa-solid fa-image"></i>';
      });
    });

    resultsGrid.querySelectorAll("[data-view-id]").forEach((button) => {
      button.addEventListener("click", () => verImovel(button.dataset.viewId));
    });

    resultsGrid.querySelectorAll("[data-schedule-id]").forEach((button) => {
      button.addEventListener("click", () =>
        agendarVisita(button.dataset.scheduleId, button),
      );
    });
  }

  function filtrarImoveis(query) {
    const querySemFiltros =
      !query.location && !query.type && !query.price && !query.rooms;

    return state.allImoveis.filter((imovel) => {
      const finalidade = normalizeText(imovel.finalidade);
      const matchMode =
        querySemFiltros || query.mode === "todos"
          ? true
          : query.mode === "alugar"
            ? finalidade.includes("alugu") || finalidade.includes("loca")
            : finalidade.includes("vend");
      const termoLocalizacao = normalizeText(query.location);
      const matchLocation = termoLocalizacao
        ? [imovel.cidade, imovel.bairro, imovel.endereco, imovel.estado]
            .filter(Boolean)
            .some((value) => normalizeText(value).includes(termoLocalizacao))
        : true;
      const matchType = query.type
        ? normalizeText(imovel.tipo) === normalizeText(query.type)
        : true;
      const matchRooms = query.rooms
        ? Number(imovel.quartos || 0) >= Number(query.rooms)
        : true;
      const matchPrice = query.price
        ? (() => {
            const [minRaw, maxRaw] = query.price.split("-");
            const min = minRaw ? Number(minRaw) : 0;
            const max = maxRaw ? Number(maxRaw) : Number.POSITIVE_INFINITY;
            return imovel.valor >= min && imovel.valor <= max;
          })()
        : true;

      return (
        matchMode && matchLocation && matchType && matchRooms && matchPrice
      );
    });
  }

  async function requestImoveis(route) {
    const data = await apiRequest(route);
    const lista = extractRecords(data, "imoveis");

    logImoveisPublicos("resposta completa da API", {
      rota: route,
      resposta: data,
    });
    logImoveisPublicos("lista extraída", {
      rota: route,
      quantidade: lista.length,
      lista,
    });

    return lista;
  }

  function isImovelDisponivel(imovel) {
    const status = normalizeText(imovel.status);
    return status === "disponivel" || status.includes("dispon");
  }

  async function loadImoveis() {
    if (state.imoveisLoaded) return state.allImoveis;
    if (state.imoveisLoadingPromise) return state.imoveisLoadingPromise;

    state.imoveisLoadingPromise = (async () => {
      let imoveis = [];

      try {
        imoveis = (await requestImoveis("/imoveis")).filter(isImovelDisponivel);
      } catch (error) {
        try {
          const fallbackImoveis = await requestImoveis("/imoveis/disponiveis");
          imoveis = fallbackImoveis.filter(isImovelDisponivel);
        } catch (fallbackError) {
          throw fallbackError;
        }
      }

      state.allImoveis = imoveis.map(normalizeImovel);
      logImoveisPublicos("quantidade antes dos filtros", {
        quantidade: state.allImoveis.length,
        imoveis: state.allImoveis,
      });
      state.imoveisLoaded = true;
      updateTipos();

      return state.allImoveis;
    })();

    try {
      return await state.imoveisLoadingPromise;
    } finally {
      state.imoveisLoadingPromise = null;
    }
  }

  async function runSearch(query) {
    if (!resultsSection || !resultsTitle || !resultsErrorMessage) return;

    const searchRequestId = ++state.searchRequestId;

    resultsSection.hidden = false;
    resultsTitle.textContent = `Resultados de ${query.mode === "todos" ? "imóveis" : query.mode === "comprar" ? "compra" : "aluguel"}${query.location ? ` em ${query.location}` : ""}`;
    setResultsState("loading");
    setButtonLoading(searchSubmit, true, "Buscando...");
    resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });

    try {
      await loadImoveis();

      if (searchRequestId !== state.searchRequestId) return;

      const filtered = filtrarImoveis(query);
      logImoveisPublicos("quantidade depois dos filtros", {
        query,
        quantidade: filtered.length,
        imoveis: filtered,
      });

      if (!filtered.length) {
        setResultsState("empty");
        return;
      }

      renderResults(filtered);
      setResultsState("success");
    } catch (error) {
      if (searchRequestId !== state.searchRequestId) return;

      resultsErrorMessage.textContent = publicErrorMessage(
        error,
        "Nao foi possivel carregar os imoveis agora.",
      );
      setResultsState("error");
    } finally {
      if (searchRequestId === state.searchRequestId) {
        setButtonLoading(searchSubmit, false);
      }
    }
  }

  searchForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(searchForm).entries());
    state.lastQuery = { mode: state.activeMode, ...data };
    runSearch(state.lastQuery);
  });

  resultsClose?.addEventListener("click", () => {
    resultsSection.hidden = true;
  });

  resultsRetry?.addEventListener("click", () => {
    if (state.lastQuery) runSearch(state.lastQuery);
  });

  if (window.location.hash === "#resultsSection") {
    state.lastQuery = {
      mode: "todos",
      location: "",
      type: "",
      price: "",
      rooms: "",
    };
    runSearch(state.lastQuery);
  }

  const redirectAfterLogin = localStorage.getItem(
    "portaCerta_redirectAfterLogin",
  );
  if (getToken() && redirectAfterLogin) {
    localStorage.removeItem("portaCerta_redirectAfterLogin");
  }

  window.PortaCertaAuth?.renderNavbarSession();
});
