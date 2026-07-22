const API_BASE_URL = window.PortaCertaConfig.API_BASE_URL;
const resolvePath = window.PortaCertaConfig.resolvePath;

const token = new URLSearchParams(window.location.search).get("token") || "";
const estadoToken = document.getElementById("estadoToken");
const form = document.getElementById("formRedefinirSenha");
const campoNovaSenha = document.getElementById("novaSenha");
const campoConfirmarSenha = document.getElementById("confirmarSenha");
const erroNovaSenha = document.getElementById("erroNovaSenha");
const erroConfirmarSenha = document.getElementById("erroConfirmarSenha");
const btnRedefinir = document.getElementById("btnRedefinir");
const mensagemFormulario = document.getElementById("mensagemFormulario");
const linkNovoPedido = document.getElementById("linkNovoPedido");

function inicializar() {
  document.querySelectorAll("#anoAtual").forEach((elemento) => {
    elemento.textContent = new Date().getFullYear();
  });

  configurarEventos();
  validarTokenInicial();
}

function configurarEventos() {
  form?.addEventListener("submit", aoEnviarFormulario);
  campoNovaSenha?.addEventListener("input", () => {
    atualizarRequisitos();
    limparErro(campoNovaSenha, erroNovaSenha);
  });
  campoConfirmarSenha?.addEventListener("input", () =>
    limparErro(campoConfirmarSenha, erroConfirmarSenha),
  );
  document.querySelectorAll(".toggle-password").forEach((botao) => {
    botao.addEventListener("click", () => alternarSenha(botao));
  });
}

async function validarTokenInicial() {
  if (!token) {
    mostrarTokenInvalido();
    return;
  }

  try {
    const resposta = await fetch(
      `${API_BASE_URL}/auth/reset-password/${encodeURIComponent(token)}`,
    );
    const dados = await resposta.json().catch(() => ({}));

    if (!resposta.ok || dados.valido !== true) {
      mostrarTokenInvalido();
      return;
    }

    estadoToken.hidden = true;
    form.hidden = false;
    campoNovaSenha.focus();
  } catch (error) {
    mostrarTokenInvalido();
  }
}

async function aoEnviarFormulario(evento) {
  evento.preventDefault();
  esconderMensagem();

  if (!validarFormulario()) return;

  setLoading(true);

  try {
    const resposta = await fetch(`${API_BASE_URL}/auth/reset-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        token,
        novaSenha: campoNovaSenha.value,
        confirmarSenha: campoConfirmarSenha.value,
      }),
    });

    const dados = await resposta.json().catch(() => ({}));

    if (resposta.status === 429) {
      mostrarMensagem(
        dados.mensagem ||
          "Muitas tentativas de redefinição. Aguarde alguns instantes.",
        "error",
      );
      return;
    }

    if (!resposta.ok || !dados.sucesso) {
      mostrarMensagem("Link inválido ou expirado. Solicite um novo link.", "error");
      linkNovoPedido.hidden = false;
      return;
    }

    mostrarMensagem("Senha redefinida com sucesso. Redirecionando para o login...", "success");
    form.reset();
    atualizarRequisitos();

    window.setTimeout(() => {
      window.location.href = resolvePath("pages/login/index.html");
    }, 1600);
  } catch (error) {
    mostrarMensagem(
      "Não foi possível redefinir a senha agora. Tente novamente em alguns minutos.",
      "error",
    );
  } finally {
    setLoading(false);
  }
}

function validarFormulario() {
  const senha = campoNovaSenha.value;
  const confirmacao = campoConfirmarSenha.value;
  const regras = obterRegrasSenha(senha);

  if (!Object.values(regras).every(Boolean)) {
    mostrarErro(
      campoNovaSenha,
      erroNovaSenha,
      "A senha deve cumprir todos os requisitos.",
    );
    campoNovaSenha.focus();
    return false;
  }

  if (senha !== confirmacao) {
    mostrarErro(
      campoConfirmarSenha,
      erroConfirmarSenha,
      "As senhas não coincidem.",
    );
    campoConfirmarSenha.focus();
    return false;
  }

  return true;
}

function obterRegrasSenha(senha) {
  return {
    length: senha.length >= 8,
    upper: /[A-Z]/.test(senha),
    lower: /[a-z]/.test(senha),
    number: /\d/.test(senha),
  };
}

function atualizarRequisitos() {
  const regras = obterRegrasSenha(campoNovaSenha.value);

  Object.entries(regras).forEach(([regra, valida]) => {
    document
      .querySelector(`[data-rule="${regra}"]`)
      ?.classList.toggle("is-valid", valida);
  });
}

function alternarSenha(botao) {
  const campo = document.getElementById(botao.dataset.target);
  if (!campo) return;

  const visivel = campo.type === "text";
  campo.type = visivel ?"password" : "text";

  const icone = botao.querySelector("i");
  icone.classList.toggle("fa-eye", visivel);
  icone.classList.toggle("fa-eye-slash", !visivel);
  botao.setAttribute("aria-label", visivel ?"Mostrar senha" : "Esconder senha");
}

function mostrarTokenInvalido() {
  form.hidden = true;
  linkNovoPedido.hidden = false;
  estadoToken.className = "token-state is-error";
  estadoToken.innerHTML =
    '<i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><span>Link inválido ou expirado.</span>';
}

function mostrarErro(campoInput, elementoErro, mensagem) {
  elementoErro.textContent = mensagem;
  campoInput.closest(".field-control")?.classList.add("is-invalid");
}

function limparErro(campoInput, elementoErro) {
  elementoErro.textContent = "";
  campoInput.closest(".field-control")?.classList.remove("is-invalid");
}

function setLoading(isLoading) {
  btnRedefinir.disabled = isLoading;
  btnRedefinir.classList.toggle("is-loading", isLoading);
  btnRedefinir.querySelector(".button-text").textContent = isLoading
    ?"Atualizando..."
    : "Atualizar senha";
}

function mostrarMensagem(mensagem, tipo) {
  mensagemFormulario.textContent = mensagem;
  mensagemFormulario.className = `form-message is-visible ${
    tipo === "success" ?"is-success" : ""
  }`;
}

function esconderMensagem() {
  mensagemFormulario.textContent = "";
  mensagemFormulario.className = "form-message";
}

window.addEventListener("load", inicializar);
