const API_URL = window.PortaCertaConfig.API_URL;
const MENSAGEM_GENERICA =
  "Se o e-mail informado estiver cadastrado, enviaremos as instruções para redefinir sua senha.";

const form = document.getElementById("formEsqueciSenha");
const campoEmail = document.getElementById("email");
const erroEmail = document.getElementById("erroEmail");
const btnEnviar = document.getElementById("btnEnviar");
const mensagemFormulario = document.getElementById("mensagemFormulario");

function inicializar() {
  document.querySelectorAll("#anoAtual").forEach((elemento) => {
    elemento.textContent = new Date().getFullYear();
  });

  form?.addEventListener("submit", aoEnviarFormulario);
  campoEmail?.addEventListener("input", () => limparErroEmail());
}

async function aoEnviarFormulario(evento) {
  evento.preventDefault();
  esconderMensagem();

  const email = campoEmail.value.trim().toLowerCase();

  if (!validarEmail(email)) {
    mostrarErroEmail("Informe um e-mail válido.");
    campoEmail.focus();
    return;
  }

  setLoading(true);

  try {
    const resposta = await fetch(`${API_URL}/api/auth/forgot-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email }),
    });

    if (resposta.status === 429) {
      mostrarMensagem("Muitas solicitações. Tente novamente em alguns minutos.", "error");
      return;
    }

    if (!resposta.ok) {
      throw new Error("Nao foi possivel enviar a solicitacao agora.");
    }

    mostrarMensagem(MENSAGEM_GENERICA, "success");
    form.reset();
  } catch (error) {
    mostrarMensagem(
      "Não foi possível enviar a solicitação agora. Tente novamente em alguns minutos.",
      "error",
    );
  } finally {
    setLoading(false);
  }
}

function validarEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function mostrarErroEmail(mensagem) {
  erroEmail.textContent = mensagem;
  campoEmail.closest(".field-control")?.classList.add("is-invalid");
}

function limparErroEmail() {
  erroEmail.textContent = "";
  campoEmail.closest(".field-control")?.classList.remove("is-invalid");
}

function setLoading(isLoading) {
  btnEnviar.disabled = isLoading;
  btnEnviar.classList.toggle("is-loading", isLoading);
  btnEnviar.querySelector(".button-text").textContent = isLoading
    ?"Enviando..."
    : "Enviar link de recuperação";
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
