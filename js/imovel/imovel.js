const API_URL = window.PortaCertaConfig.API_URL;
const resolvePath = window.PortaCertaConfig.resolvePath;
const publicErrorMessage = window.PortaCertaConfig.getPublicErrorMessage;
const API_ORIGIN = new URL(API_URL).origin;

const detailState = {
  imovel: null,
  imagens: [],
  scheduling: false,
  horariosVisita: [],
  selectedHorario: "",
  reviewRating: 0,
  sendingReview: false,
  rentProcessing: false,
  rentStatus: null,
};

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

function getStoredUserId() {
  return Number(getStoredUser()?.id || 0);
}

function canScheduleVisit() {
  const perfil = getUserProfile();
  return perfil === "locatario";
}

function canRentNow() {
  const perfil = getUserProfile();
  return perfil === "locatario";
}

function canReviewOwner() {
  const perfil = getUserProfile();
  return perfil === "locatario";
}

async function apiRequest(endpoint, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getToken();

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

  if (payload?.sucesso === false) {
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
  if (Array.isArray(response[key])) return response[key];
  if (Array.isArray(response.dados)) return response.dados;
  if (Array.isArray(response.data)) return response.data;
  return [];
}

function extractRecord(response, key) {
  if (!response || typeof response !== "object") return null;
  if (Array.isArray(response)) return response[0] || null;

  if (response[key] && typeof response[key] === "object") {
    return response[key];
  }

  if (response.imovel && typeof response.imovel === "object") {
    return response.imovel;
  }

  if (response.dados && typeof response.dados === "object") {
    return response.dados;
  }

  if (response.data && typeof response.data === "object") {
    return response.data;
  }

  return response;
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
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  });
}

function normalizeStatus(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function imovelEstaDisponivel(status) {
  const normalizado = normalizeStatus(status);
  return normalizado === "disponivel" || normalizado.includes("dispon");
}

function todayISO() {
  const hoje = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${hoje.getFullYear()}-${pad(hoje.getMonth() + 1)}-${pad(hoje.getDate())}`;
}

function getImovelId() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id")?.trim();

  if (!id || ["undefined", "null"].includes(id.toLowerCase())) return null;

  return id;
}

function montarMensagemWhatsApp(imovel) {
  const codigo = imovel?.codigo || imovel?.id || "Nao informado";
  const titulo = imovel?.titulo || "Imovel Porta Certa";
  const cidade = imovel?.cidade || "Nao informada";
  const link = window.location.href;

  return [
    "Ol\u00e1! Gostaria de mais informa\u00e7\u00f5es sobre este im\u00f3vel anunciado na Porta Certa.",
    "",
    `C\u00f3digo: ${codigo}`,
    `T\u00edtulo: ${titulo}`,
    `Cidade: ${cidade}`,
    "",
    "Link:",
    link,
  ].join("\n");
}

function getInitials(name) {
  return (
    String(name || "PC")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "PC"
  );
}

function formatRating(value) {
  return Number(value || 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

function renderStars(media) {
  const rating = Number(media || 0);

  if (!rating) return "☆ ☆ ☆ ☆ ☆";

  return [1, 2, 3, 4, 5]
    .map((star) => (rating >= star - 0.25 ?"★" : "☆"))
    .join(" ");
}

function setDetailState(nextState) {
  const loading = document.getElementById("detailLoading");
  const error = document.getElementById("detailError");
  const content = document.getElementById("detailContent");
  const states = {
    loading,
    error,
    content,
  };

  Object.entries(states).forEach(([stateName, element]) => {
    if (!element) return;

    const isActive = stateName === nextState;
    element.hidden = !isActive;
    element.style.display = isActive ?"" : "none";
  });
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function setButtonLoading(button, loading, text = "Carregando...") {
  if (!button) return;

  if (loading) {
    button.dataset.originalHtml = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> ${escapeHtml(text)}`;
    return;
  }

  button.disabled = false;
  if (button.dataset.originalHtml) {
    button.innerHTML = button.dataset.originalHtml;
    delete button.dataset.originalHtml;
  }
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
    <i class="fa-solid ${type === "success" ?"fa-circle-check" : type === "error" ?"fa-circle-xmark" : "fa-circle-info"}"></i>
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

function redirectToLogin() {
  localStorage.setItem("portaCerta_redirectAfterLogin", window.location.href);
  window.location.href = resolvePath("pages/login/index.html");
}

function imagemUrl(imovelId, imagem) {
  return normalizeUploadUrl(
    imagem.url ||
      imagem.arquivo_url ||
      `/uploads/imoveis/${imovelId}/${imagem.arquivo}`,
  );
}

function renderGaleria(imovel, imagens) {
  const main = document.getElementById("detailMainImage");
  const thumbs = document.getElementById("detailThumbs");

  if (!main || !thumbs) return;

  const principal = imagens.find((imagem) => Boolean(imagem.principal)) || imagens[0];

  if (!principal) {
    main.innerHTML = '<i class="fa-solid fa-image"></i>';
    thumbs.innerHTML = "";
    return;
  }

  const setMainImage = (imagem) => {
    main.innerHTML = `<img src="${escapeHtml(imagemUrl(imovel.id, imagem))}" alt="${escapeHtml(imovel.titulo || "Imovel")}" />`;
  };

  setMainImage(principal);
  thumbs.innerHTML = imagens
    .map(
      (imagem) => `
        <button type="button" class="detail-thumb" data-image-id="${escapeHtml(imagem.id)}">
          <img src="${escapeHtml(imagemUrl(imovel.id, imagem))}" alt="Foto do imovel" />
        </button>
      `,
    )
    .join("");

  thumbs.querySelectorAll("[data-image-id]").forEach((button) => {
    button.addEventListener("click", () => {
      const imagem = imagens.find(
        (item) => String(item.id) === String(button.dataset.imageId),
      );
      if (imagem) setMainImage(imagem);
    });
  });
}

function feature(label, value, icon) {
  if (value === undefined || value === null || value === "" || value === false) return "";
  const formatted = value === true ?"Sim" : value;
  return `
    <div class="detail-feature">
      <i class="fa-solid ${icon}"></i>
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(formatted)}</strong>
    </div>
  `;
}

function renderImovel(imovel, imagens) {
  const localizacao = [
    imovel.endereco,
    imovel.numero,
    imovel.bairro,
    imovel.cidade,
    imovel.estado,
  ]
    .filter(Boolean)
    .join(", ");

  setText("detailTipo", imovel.tipo || "Imovel");
  setText("detailTitulo", imovel.titulo || "Imovel disponivel");
  setText("detailValor", formatCurrency(imovel.valor));
  setText("detailLocalizacao", localizacao || "Localizacao nao informada");
  setText("detailDescricao", imovel.descricao || "Nenhuma descricao informada.");

  const caracteristicas = document.getElementById("detailCaracteristicas");
  if (caracteristicas) {
    caracteristicas.innerHTML =
      [
        feature("Tipo", imovel.tipo, "fa-house"),
        feature("Finalidade", imovel.finalidade, "fa-key"),
        feature("Area", imovel.area ?`${imovel.area} m2` : "", "fa-ruler-combined"),
        feature("Quartos", imovel.quartos, "fa-bed"),
        feature("Banheiros", imovel.banheiros, "fa-shower"),
        feature("Vagas", imovel.vagas, "fa-car"),
        feature("Mobiliado", Boolean(imovel.mobiliado), "fa-couch"),
        feature("Aceita pet", Boolean(imovel.aceita_pet), "fa-paw"),
      ]
        .filter(Boolean)
        .join("") || "<p>Nenhuma caracteristica informada.</p>";
  }

  renderGaleria(imovel, imagens);
  renderWhatsappButton(imovel);
  renderOwnerCard(imovel);
  renderRentButtonState();
}

function getRentElements() {
  return {
    modal: document.getElementById("rentModal"),
    summary: document.getElementById("rentSummary"),
    terms: document.getElementById("rentTerms"),
    feedback: document.getElementById("rentFeedback"),
    confirm: document.getElementById("btnConfirmRent"),
    button: document.getElementById("btnAlugarAgora"),
  };
}

function setRentFeedback(message = "", type = "") {
  const { feedback } = getRentElements();
  if (!feedback) return;
  feedback.textContent = publicErrorMessage(message, "");
  feedback.className = type ? `is-${type}` : "";
}

function getRentCheckoutUrl(status = detailState.rentStatus) {
  return status?.initPoint || status?.checkout_url || status?.sandbox_checkout_url || "";
}

function getRentButtonConfig() {
  const imovel = detailState.imovel;
  const status = detailState.rentStatus;
  const estado = status?.estado;
  const owner = imovel?.proprietario || {};

  if (!imovel?.id) {
    return {
      html: '<i class="fa-solid fa-key"></i> Alugar agora',
      disabled: true,
    };
  }

  if (estado === "pendente") {
    return {
      html: '<i class="fa-solid fa-credit-card"></i> Continuar pagamento',
      disabled: false,
    };
  }

  if (estado === "analise") {
    return {
      html: '<i class="fa-solid fa-hourglass-half"></i> Pagamento em analise',
      disabled: true,
    };
  }

  if (estado === "rejeitado" || estado === "cancelado") {
    return {
      html: '<i class="fa-solid fa-rotate"></i> Tentar pagamento novamente',
      disabled: false,
    };
  }

  if (estado === "aprovado" || estado === "alugado") {
    return {
      html: '<i class="fa-solid fa-circle-check"></i> Imovel alugado',
      disabled: true,
    };
  }

  if (estado === "proprio" || Number(owner.usuario_id) === getStoredUserId()) {
    return {
      html: '<i class="fa-solid fa-ban"></i> Seu imovel',
      disabled: true,
    };
  }

  if (getToken() && !canRentNow()) {
    return {
      html: '<i class="fa-solid fa-key"></i> Alugar agora',
      disabled: true,
    };
  }

  if (!imovelEstaDisponivel(imovel.status)) {
    return {
      html: '<i class="fa-solid fa-lock"></i> Indisponivel',
      disabled: true,
    };
  }

  return {
    html: '<i class="fa-solid fa-key"></i> Alugar agora',
    disabled: false,
  };
}

function renderRentButtonState() {
  const { button } = getRentElements();
  if (!button || detailState.rentProcessing) return;

  const config = getRentButtonConfig();
  button.innerHTML = config.html;
  button.disabled = Boolean(config.disabled);
}

function renderRentSummary() {
  const { summary } = getRentElements();
  const imovel = detailState.imovel || {};
  const owner = imovel.proprietario || {};
  const localizacao = [
    imovel.endereco,
    imovel.numero,
    imovel.bairro,
    imovel.cidade,
    imovel.estado,
  ]
    .filter(Boolean)
    .join(", ");
  const valorTotal = Number(imovel.valor || 0);
  const valorComissao = Math.round(valorTotal * 100 * 0.5) / 100;
  const valorProprietario = Math.round((valorTotal * 100 - valorComissao * 100)) / 100;

  if (!summary) return;

  summary.innerHTML = `
    <div class="rent-summary__property">
      <strong>${escapeHtml(imovel.titulo || "Imovel Porta Certa")}</strong>
      <span>${escapeHtml(localizacao || "Endereco nao informado")}</span>
      <span>Proprietario: ${escapeHtml(owner.nome || "Nao informado")}</span>
    </div>
    <div class="rent-summary__grid">
      <div class="rent-summary__item">
        <span>Valor mensal</span>
        <strong>${escapeHtml(formatCurrency(valorTotal))}</strong>
      </div>
      <div class="rent-summary__item">
        <span>Primeiro pagamento</span>
        <strong>${escapeHtml(formatCurrency(valorTotal))}</strong>
      </div>
      <div class="rent-summary__item">
        <span>Comissao Porta Certa</span>
        <strong>${escapeHtml(formatCurrency(valorComissao))}</strong>
      </div>
      <div class="rent-summary__item">
        <span>Valor previsto ao proprietario</span>
        <strong>${escapeHtml(formatCurrency(valorProprietario))}</strong>
      </div>
    </div>
    <div class="rent-summary__notice">
      <i class="fa-solid fa-shield-halved"></i>
      <span>A Comissao do Primeiro Pagamento e aplicada uma unica vez neste contrato: 50% do primeiro aluguel para o Porta Certa e 50% como valor previsto ao proprietario. O pagamento so sera considerado aprovado apos confirmacao oficial do Mercado Pago.</span>
    </div>
  `;
}

function openRentModal() {
  const { modal, terms } = getRentElements();
  if (!modal || !detailState.imovel?.id) return;

  renderRentSummary();
  setRentFeedback("");
  if (terms) terms.checked = false;

  modal.hidden = false;
  modal.style.display = "flex";
  document.body.style.overflow = "hidden";
}

function closeRentModal() {
  const { modal, terms } = getRentElements();
  if (!modal) return;

  modal.hidden = true;
  modal.style.display = "none";
  document.body.style.overflow = "";
  setRentFeedback("");
  if (terms) terms.checked = false;
}

async function carregarStatusAluguel() {
  if (!detailState.imovel?.id || !getToken() || !canRentNow()) {
    renderRentButtonState();
    return;
  }

  try {
    detailState.rentStatus = await apiRequest(
      `/pagamentos/imovel/${encodeURIComponent(detailState.imovel.id)}/status`,
    );
  } catch (error) {
    detailState.rentStatus = null;
  } finally {
    renderRentButtonState();
  }
}

async function alugarAgoraAtual() {
  const imovel = detailState.imovel;
  const owner = imovel?.proprietario || {};
  const estado = detailState.rentStatus?.estado;

  if (!imovel?.id) return;

  if (!getToken()) {
    showMessage("info", "Login necessario", "Entre na sua conta para alugar este imovel.");
    window.setTimeout(redirectToLogin, 900);
    return;
  }

  if (!canRentNow()) {
    showMessage(
      "error",
      "Perfil nao permitido",
      "Use uma conta de locatario para alugar imoveis.",
    );
    return;
  }

  if (Number(owner.usuario_id) === getStoredUserId()) {
    showMessage("error", "Aluguel indisponivel", "Voce nao pode alugar o proprio imovel.");
    return;
  }

  if (estado === "pendente") {
    const checkoutUrl = getRentCheckoutUrl();
    if (checkoutUrl) {
      window.location.href = checkoutUrl;
      return;
    }
  }

  if (estado === "analise") {
    showMessage("info", "Pagamento em analise", "Aguarde a confirmacao do Mercado Pago.");
    return;
  }

  if (estado === "aprovado" || estado === "alugado") {
    showMessage("success", "Imovel alugado", "Este aluguel ja esta registrado.");
    return;
  }

  if (!imovelEstaDisponivel(imovel.status)) {
    showMessage("error", "Indisponivel", "Este imovel nao esta disponivel para aluguel.");
    return;
  }

  openRentModal();
}

function mensagemPagamentoPorStatus(status, fallback) {
  const mensagens = {
    401: "Sua sessao expirou. Faca login novamente.",
    403: "Voce nao tem permissao para alugar este imovel.",
    404: "Imovel nao encontrado.",
    409: "Este imovel nao esta disponivel para aluguel agora.",
    429: "Muitas tentativas. Aguarde alguns instantes antes de tentar novamente.",
  };

  return mensagens[status] || fallback || "Nao foi possivel preparar o pagamento.";
}

async function confirmarAluguelAtual() {
  const { terms, confirm } = getRentElements();

  if (!terms?.checked) {
    setRentFeedback("Confirme os Termos de Uso para continuar.", "error");
    return;
  }

  if (detailState.rentProcessing) return;

  detailState.rentProcessing = true;
  setButtonLoading(confirm, true, "Preparando pagamento...");
  setRentFeedback("");

  try {
    const response = await apiRequest("/pagamentos/mercado-pago/preferencia", {
      method: "POST",
      body: JSON.stringify({
        imovelId: Number(detailState.imovel.id),
      }),
    });
    const checkoutUrl =
      response.initPoint || response.checkout_url || response.sandbox_checkout_url;

    if (!checkoutUrl) {
      throw new Error("Nao foi possivel preparar o pagamento.");
    }

    detailState.rentStatus = {
      estado: "pendente",
      ...response,
    };
    renderRentButtonState();
    window.location.href = checkoutUrl;
  } catch (error) {
    setRentFeedback(mensagemPagamentoPorStatus(error.status, error.message), "error");
    showMessage(
      "error",
      "Pagamento",
      mensagemPagamentoPorStatus(error.status, error.message),
    );
  } finally {
    detailState.rentProcessing = false;
    setButtonLoading(confirm, false);
  }
}

function renderWhatsappButton(imovel) {
  const button = document.getElementById("btnWhatsapp");
  const unavailable = document.getElementById("btnWhatsappUnavailable");
  const getOfficialWhatsAppUrl =
    window.PortaCertaConfig?.getWhatsAppUrl || window.getPortaCertaWhatsAppUrl;

  if (!button || !unavailable) return;

  if (typeof getOfficialWhatsAppUrl !== "function") {
    button.hidden = true;
    button.removeAttribute("href");
    unavailable.hidden = false;
    return;
  }

  button.href = getOfficialWhatsAppUrl(montarMensagemWhatsApp(imovel));
  button.hidden = false;
  unavailable.hidden = true;
}

function renderOwnerCard(imovel) {
  const owner = imovel?.proprietario || {};
  const card = document.getElementById("ownerCard");
  const avatar = document.getElementById("ownerAvatar");
  const name = document.getElementById("ownerName");
  const stars = document.getElementById("ownerStars");
  const ratingText = document.getElementById("ownerRatingText");
  const reviewCount = document.getElementById("ownerReviewCount");
  const button = document.getElementById("btnAvaliarProprietario");
  const total = Number(owner.total_avaliacoes || 0);
  const media = owner.avaliacao_media;

  if (!card || !owner.id) return;

  card.hidden = false;
  if (avatar) avatar.textContent = getInitials(owner.nome);
  if (name) name.textContent = owner.nome || "Proprietário";

  if (stars) stars.textContent = renderStars(media);

  if (total > 0 && media !== null && media !== undefined) {
    if (ratingText) ratingText.textContent = `${formatRating(media)} de 5`;
    if (reviewCount) {
      reviewCount.textContent = `${total} ${total === 1 ?"avaliação" : "avaliações"}`;
    }
  } else {
    if (ratingText) ratingText.textContent = "Sem avaliações ainda";
    if (reviewCount) reviewCount.textContent = "Sem avaliações ainda";
  }

  if (button) {
    const isSelf = Number(owner.usuario_id) === getStoredUserId();
    button.hidden = isSelf || ["proprietario", "admin"].includes(getUserProfile());
  }
}

function getVisitElements() {
  return {
    modal: document.getElementById("visitModal"),
    form: document.getElementById("visitForm"),
    propertyName: document.getElementById("visitPropertyName"),
    date: document.getElementById("visitDate"),
    phone: document.getElementById("visitPhone"),
    people: document.getElementById("visitPeople"),
    notes: document.getElementById("visitNotes"),
    hours: document.getElementById("visitHours"),
    hoursState: document.getElementById("visitHoursState"),
    feedback: document.getElementById("visitFeedback"),
    submit: document.getElementById("btnSubmitVisit"),
  };
}

function setVisitFeedback(message = "", type = "") {
  const { feedback } = getVisitElements();
  if (!feedback) return;
  feedback.textContent = publicErrorMessage(message, "");
  feedback.className = type ? `is-${type}` : "";
}

function setVisitHoursState(message = "", type = "") {
  const { hoursState } = getVisitElements();
  if (!hoursState) return;
  hoursState.textContent = publicErrorMessage(message, "");
  hoursState.className = `visit-hours-state${type ? ` is-${type}` : ""}`;
}

function renderVisitHours(horarios = []) {
  const { hours } = getVisitElements();
  if (!hours) return;

  detailState.horariosVisita = horarios;
  detailState.selectedHorario = "";

  const disponiveis = horarios.filter((item) => item.disponivel);

  if (!horarios.length) {
    hours.innerHTML = "";
    setVisitHoursState("Nenhum horario encontrado para esta data.", "error");
    return;
  }

  if (!disponiveis.length) {
    setVisitHoursState("Nenhum horario disponivel para esta data.", "error");
  } else {
    setVisitHoursState("Escolha um dos horarios disponiveis.", "success");
  }

  hours.innerHTML = horarios
    .map((item) => {
      const disabled = item.disponivel ? "" : "disabled";
      const title = item.ocupado
        ? "Horario ocupado"
        : item.passado
          ? "Horario ja passou"
          : "Horario disponivel";

      return `
        <button
          type="button"
          class="visit-hour"
          data-visit-hour="${escapeHtml(item.horario)}"
          ${disabled}
          title="${escapeHtml(title)}"
        >
          ${escapeHtml(item.horario)}
        </button>
      `;
    })
    .join("");

  hours.querySelectorAll("[data-visit-hour]").forEach((button) => {
    button.addEventListener("click", () => {
      detailState.selectedHorario = button.dataset.visitHour;
      hours.querySelectorAll(".visit-hour").forEach((item) => {
        item.classList.toggle("is-selected", item === button);
      });
      setVisitFeedback("");
    });
  });
}

async function carregarHorariosVisita() {
  const { date, hours } = getVisitElements();
  const data = date?.value;

  if (!detailState.imovel?.id || !data) return;

  if (hours) hours.innerHTML = "";
  setVisitFeedback("");
  setVisitHoursState("Carregando horarios...");

  try {
    const response = await apiRequest(
      `/visitas/imovel/${encodeURIComponent(detailState.imovel.id)}/horarios?data=${encodeURIComponent(data)}`,
    );
    renderVisitHours(extractRecords(response, "horarios"));
  } catch (error) {
    if (error.status === 401) {
      setVisitHoursState("Sessao expirada. Entre novamente para continuar.", "error");
      return;
    }
    setVisitHoursState(error.message || "Erro ao carregar horarios.", "error");
  }
}

async function preencherTelefoneUsuario() {
  const { phone } = getVisitElements();
  if (!phone) return;

  const usuarioLocal = getStoredUser();
  if (usuarioLocal?.telefone) {
    phone.value = usuarioLocal.telefone;
    return;
  }

  try {
    const usuario = await apiRequest("/usuarios/me");
    if (usuario?.telefone) phone.value = usuario.telefone;
  } catch (error) {
    phone.value = "";
  }
}

async function openVisitModal() {
  const { modal, propertyName, date, people, notes } = getVisitElements();
  if (!modal || !detailState.imovel?.id) return;

  propertyName.textContent = detailState.imovel.titulo || "Imovel Porta Certa";
  date.min = todayISO();
  date.value = todayISO();
  people.value = "1";
  notes.value = "";
  setVisitFeedback("");
  renderVisitHours([]);

  modal.hidden = false;
  modal.style.display = "block";
  document.body.style.overflow = "hidden";
  await preencherTelefoneUsuario();
  await carregarHorariosVisita();
}

function closeVisitModal() {
  const { modal, form } = getVisitElements();
  if (!modal) return;

  modal.hidden = true;
  modal.style.display = "none";
  document.body.style.overflow = "";
  detailState.selectedHorario = "";
  form?.reset();
}

async function submitVisit(event) {
  event.preventDefault();

  const { date, phone, people, notes, submit } = getVisitElements();
  const data = date.value;
  const telefone = phone.value.trim();
  const quantidade = Number.parseInt(people.value, 10);

  setVisitFeedback("");

  if (!data || data < todayISO()) {
    setVisitFeedback("Escolha uma data futura.", "error");
    date.focus();
    return;
  }

  if (!detailState.selectedHorario) {
    setVisitFeedback("Escolha um horario disponivel.", "error");
    return;
  }

  if (!telefone) {
    setVisitFeedback("Informe um telefone para contato.", "error");
    phone.focus();
    return;
  }

  if (!Number.isInteger(quantidade) || quantidade < 1) {
    setVisitFeedback("Informe a quantidade de visitantes.", "error");
    people.focus();
    return;
  }

  if (detailState.scheduling) return;
  detailState.scheduling = true;
  setButtonLoading(submit, true, "Enviando...");

  try {
    await apiRequest("/visitas", {
      method: "POST",
      body: JSON.stringify({
        imovel_id: Number(detailState.imovel.id),
        data_visita: data,
        horario: detailState.selectedHorario,
        telefone,
        quantidade_pessoas: quantidade,
        observacoes: notes.value.trim(),
      }),
    });

    setVisitFeedback("Agendamento enviado com sucesso.", "success");
    showMessage(
      "success",
      "Visita agendada",
      "Solicitacao enviada para o proprietario.",
    );
    await carregarHorariosVisita();
    window.setTimeout(closeVisitModal, 900);
  } catch (error) {
    if (error.status === 401) {
      setVisitFeedback("Sessao expirada. Entre novamente para continuar.", "error");
      window.setTimeout(redirectToLogin, 900);
      return;
    }

    if (error.status === 409) {
      setVisitFeedback("Este horario acabou de ser ocupado. Escolha outro.", "error");
      await carregarHorariosVisita();
      return;
    }

    setVisitFeedback(error.message || "Nao foi possivel agendar.", "error");
  } finally {
    detailState.scheduling = false;
    setButtonLoading(submit, false);
  }
}

function updateReviewStars(rating) {
  detailState.reviewRating = rating;
  document.querySelectorAll("[data-review-star]").forEach((button) => {
    const value = Number(button.dataset.reviewStar);
    button.classList.toggle("is-active", value <= rating);
  });
}

function openReviewModal() {
  const imovel = detailState.imovel;
  const owner = imovel?.proprietario || {};

  if (!getToken()) {
    showMessage("info", "Login necessário", "Entre na sua conta para avaliar.");
    window.setTimeout(redirectToLogin, 900);
    return;
  }

  if (!canReviewOwner()) {
    showMessage(
      "error",
      "Perfil não permitido",
      "Use uma conta de locatario para avaliar proprietarios.",
    );
    return;
  }

  if (Number(owner.usuario_id) === getStoredUserId()) {
    showMessage("error", "Avaliação", "Você não pode avaliar a si mesmo.");
    return;
  }

  document.getElementById("reviewModalTitle").textContent = "Avaliar proprietário";
  document.getElementById("reviewOwnerName").textContent =
    owner.nome ?`Proprietário: ${owner.nome}` : "Proprietário";
  document.getElementById("reviewComment").value = "";
  document.getElementById("reviewCounter").textContent = "0";
  document.getElementById("reviewFeedback").textContent = "";
  updateReviewStars(0);
  document.getElementById("reviewModal").hidden = false;
}

function closeReviewModal() {
  document.getElementById("reviewModal").hidden = true;
}

async function submitReview(event) {
  event.preventDefault();

  if (detailState.sendingReview) return;

  const imovel = detailState.imovel;
  const owner = imovel?.proprietario || {};
  const feedback = document.getElementById("reviewFeedback");
  const button = document.getElementById("btnSubmitReview");
  const comentario = document.getElementById("reviewComment")?.value || "";

  if (!detailState.reviewRating) {
    if (feedback) feedback.textContent = "Escolha uma nota de 1 a 5.";
    return;
  }

  detailState.sendingReview = true;
  setButtonLoading(button, true, "Enviando...");

  try {
    const resposta = await apiRequest(`/proprietarios/${encodeURIComponent(owner.id)}/avaliacoes`, {
      method: "POST",
      body: JSON.stringify({
        imovel_id: Number(imovel.id),
        nota: detailState.reviewRating,
        comentario,
      }),
    });

    if (resposta?.resumo) {
      detailState.imovel.proprietario.avaliacao_media = resposta.resumo.media;
      detailState.imovel.proprietario.total_avaliacoes = resposta.resumo.total;
      renderOwnerCard(detailState.imovel);
    }

    closeReviewModal();
    showMessage("success", "Avaliação enviada", "Obrigado por avaliar o proprietário.");
  } catch (error) {
    if (error.status === 401) {
      showMessage("info", "Login necessário", "Entre novamente para continuar.");
      window.setTimeout(redirectToLogin, 900);
      return;
    }

    if (feedback) {
      feedback.textContent = publicErrorMessage(
        error,
        "Nao foi possivel enviar sua avaliacao.",
      );
    }
    showMessage("error", "Avaliação", error.message);
  } finally {
    detailState.sendingReview = false;
    setButtonLoading(button, false);
  }
}

async function carregarImovel() {
  const id = getImovelId();
  const errorMessage = document.getElementById("detailErrorMessage");

  if (!id) {
    setDetailState("error");
    if (errorMessage) errorMessage.textContent = "O imovel nao foi informado.";
    return;
  }

  try {
    setDetailState("loading");

    const resposta = await apiRequest(`/imoveis/${encodeURIComponent(id)}`);

    const imovel = extractRecord(resposta, "imovel");

    if (!imovel?.id) {
      throw new Error("Imovel nao encontrado.");
    }

    const imagensResponse = await apiRequest(
      `/imoveis/${encodeURIComponent(imovel.id)}/imagens`,
    ).catch(() => []);

    detailState.imovel = imovel;
    detailState.imagens = extractRecords(imagensResponse, "imagens");
    renderImovel(imovel, detailState.imagens);
    await carregarStatusAluguel();

    setDetailState("content");
  } catch (erro) {

    if (errorMessage) {
      errorMessage.textContent = publicErrorMessage(
        erro,
        "Tente novamente em alguns instantes.",
      );
    }
    setDetailState("error");
  }
}

async function agendarVisitaAtual() {
  if (!detailState.imovel?.id) return;

  if (!getToken()) {
    showMessage("info", "Login necessario", "Entre na sua conta para agendar uma visita.");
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

  await openVisitModal();
}

document.addEventListener("DOMContentLoaded", () => {
  document
    .getElementById("btnAgendarVisita")
    ?.addEventListener("click", agendarVisitaAtual);
  document
    .getElementById("btnAlugarAgora")
    ?.addEventListener("click", alugarAgoraAtual);
  document
    .getElementById("btnConfirmRent")
    ?.addEventListener("click", confirmarAluguelAtual);
  document.querySelectorAll("[data-close-rent]").forEach((button) => {
    button.addEventListener("click", closeRentModal);
  });
  document
    .getElementById("visitForm")
    ?.addEventListener("submit", submitVisit);
  document
    .getElementById("visitDate")
    ?.addEventListener("change", carregarHorariosVisita);
  document.querySelectorAll("[data-close-visit]").forEach((button) => {
    button.addEventListener("click", closeVisitModal);
  });
  document
    .getElementById("btnAvaliarProprietario")
    ?.addEventListener("click", openReviewModal);
  document
    .getElementById("reviewForm")
    ?.addEventListener("submit", submitReview);
  document.querySelectorAll("[data-close-review]").forEach((button) => {
    button.addEventListener("click", closeReviewModal);
  });
  document.querySelectorAll("[data-review-star]").forEach((button) => {
    button.addEventListener("click", () => updateReviewStars(Number(button.dataset.reviewStar)));
  });
  document.getElementById("reviewComment")?.addEventListener("input", (event) => {
    document.getElementById("reviewCounter").textContent = String(
      event.target.value.length,
    );
  });

  carregarImovel();
});
