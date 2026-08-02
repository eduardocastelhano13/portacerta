const API_URL = window.PortaCertaConfig.API_URL;
const resolvePath = window.PortaCertaConfig.resolvePath;
const publicErrorMessage = window.PortaCertaConfig.getPublicErrorMessage;

const token = localStorage.getItem("token");
const acceptBtn = document.getElementById("acceptBtn");
const logoutBtn = document.getElementById("logoutBtn");
const termsCheckbox = document.getElementById("aceitouTermos");
const marketingCheckbox = document.getElementById("aceitouMarketing");
const alertBox = document.getElementById("acceptAlert");
const versionInfo = document.getElementById("termsVersionInfo");

function showMessage(message, success = false) {
  alertBox.textContent = publicErrorMessage(message);
  alertBox.classList.toggle("legal-success", success);
  alertBox.classList.add("show");
}

function clearMessage() {
  alertBox.textContent = "";
  alertBox.classList.remove("show", "legal-success");
}

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("usuario");
  window.location.href = resolvePath("pages/login/index.html");
}

function getDashboardUrl() {
  try {
    const usuario = JSON.parse(localStorage.getItem("usuario") || "null");
    const perfil = String(usuario?.perfil || "").toLowerCase();

    if (perfil === "admin") return resolvePath("pages/dashboard-admin/index.html");
    if (perfil === "proprietario") {
      return resolvePath("pages/dashboard-proprietario/index.html");
    }
    if (perfil === "locatario") return resolvePath("pages/dashboard-locatario/index.html");
  } catch (error) {
    return resolvePath("pages/dashboard-locatario/index.html");
  }

  return resolvePath("pages/dashboard-locatario/index.html");
}

async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_URL}/api${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(publicErrorMessage(payload, "Nao foi possivel concluir a operacao."));
  }

  return payload;
}

async function loadStatus() {
  if (!token) {
    logout();
    return;
  }

  try {
    const status = await apiRequest("/privacidade/termos-status");

    if (!status.pendente) {
      window.location.href = getDashboardUrl();
      return;
    }

    versionInfo.textContent = `Versão atual dos documentos: ${status.versao_termos_atual}. Última versão aceita: ${status.versao_termos_aceita || "nenhuma"}.`;
    marketingCheckbox.checked = Boolean(status.aceitou_marketing);
  } catch (error) {
    showMessage(error.message);
  }
}

async function acceptTerms() {
  clearMessage();

  if (!termsCheckbox.checked) {
    showMessage(
      "É necessário aceitar os Termos de Uso e a Política de Privacidade para continuar.",
    );
    return;
  }

  acceptBtn.disabled = true;
  acceptBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Salvando...';

  try {
    const resultado = await apiRequest("/privacidade/aceite", {
      method: "POST",
      body: JSON.stringify({
        aceitou_termos: true,
        aceitou_marketing: marketingCheckbox.checked,
      }),
    });

    const usuario = JSON.parse(localStorage.getItem("usuario") || "null") || {};
    usuario.termos_pendentes = false;
    usuario.termos_atualizados = true;
    usuario.versao_termos = resultado?.versao_termos_atual || usuario.versao_termos;
    usuario.aceitou_marketing = Boolean(resultado?.aceitou_marketing);
    localStorage.setItem("usuario", JSON.stringify(usuario));

    showMessage("Aceite registrado com sucesso.", true);
    window.setTimeout(() => {
      window.location.href = getDashboardUrl();
    }, 700);
  } catch (error) {
    showMessage(error.message);
    acceptBtn.disabled = false;
    acceptBtn.innerHTML = '<i class="fa-solid fa-check"></i> Aceitar e continuar';
  }
}

acceptBtn?.addEventListener("click", acceptTerms);
logoutBtn?.addEventListener("click", logout);
termsCheckbox?.addEventListener("change", clearMessage);

window.addEventListener("load", loadStatus);
