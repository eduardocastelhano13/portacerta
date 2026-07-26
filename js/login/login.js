/* =========================================================================
   PORTA CERTA — Tela de Login — login.js (JavaScript puro)
   Integrado ao endpoint de login da aplicacao.
   Nenhuma rota, controller ou regra de negócio foi alterada.
   ========================================================================= */

const API_URL = window.PortaCertaConfig.API_URL;
const resolvePath = window.PortaCertaConfig.resolvePath;
const publicErrorMessage = window.PortaCertaConfig.getPublicErrorMessage;

/* ---------------------------------------------------------------------
   1. REFERÊNCIAS DO DOM
   --------------------------------------------------------------------- */
const formLogin = document.getElementById("formLogin");
const campoEmail = document.getElementById("email");
const campoSenha = document.getElementById("senha");
const erroEmail = document.getElementById("erroEmail");
const erroSenha = document.getElementById("erroSenha");
const checkboxLembrar = document.getElementById("lembrarUsuario");
const btnEntrar = document.getElementById("btnEntrar");
const btnAlternarSenha = document.getElementById("btnAlternarSenha");
const linkEsqueciSenha = document.getElementById("linkEsqueciSenha");
const btnNaoTenhoConta = document.getElementById("btnNaoTenhoConta");
const alertaFormulario = document.getElementById("alertaFormulario");

/* ---------------------------------------------------------------------
   2. INICIALIZAÇÃO
   --------------------------------------------------------------------- */
function inicializarLogin() {
  definirAnoRodape();
  carregarUsuarioSalvo();
  configurarEventos();
}

function definirAnoRodape() {
  const anoAtual = new Date().getFullYear();
  document.querySelectorAll("#anoAtual, #anoAtualRodape").forEach((el) => {
    el.textContent = anoAtual;
  });
}

function configurarEventos() {
  formLogin.addEventListener("submit", aoEnviarFormulario);
  campoEmail.addEventListener("input", () => limparErro(campoEmail, erroEmail));
  campoSenha.addEventListener("input", () => limparErro(campoSenha, erroSenha));
  btnAlternarSenha.addEventListener("click", alternarVisibilidadeSenha);
  linkEsqueciSenha.addEventListener("click", aoClicarEsqueciSenha);
  btnNaoTenhoConta.addEventListener("click", aoClicarNaoTenhoConta);
}

/* ---------------------------------------------------------------------
   3. ENVIO DO FORMULÁRIO
   --------------------------------------------------------------------- */
async function aoEnviarFormulario(evento) {
  evento.preventDefault();
  esconderAlertaFormulario();

  const formularioValido = validarFormulario();
  if (!formularioValido) return;

  salvarLembrarUsuario();
  mostrarLoading();

  try {
    const resultado = await realizarLogin();

    if (resultado.sucesso) {
      salvarToken(resultado.token);
      salvarUsuario(resultado.usuario);
      mostrarAlertaFormulario("Bem-vindo!");
      setTimeout(redirecionarDashboard, 500);
      return;
    }

    if (resultado.credenciaisInvalidas) {
      mostrarErro(campoSenha, erroSenha, "Email ou senha inválidos.");
      mostrarAlertaFormulario("Email ou senha inválidos.");
      return;
    }

    if (resultado.muitasTentativas) {
      mostrarAlertaFormulario(resultado.mensagem);
      return;
    }

    mostrarAlertaFormulario("Nao foi possivel entrar agora. Tente novamente.");
  } catch (erro) {
    mostrarAlertaFormulario(
      publicErrorMessage(erro, "Nao foi possivel entrar agora. Tente novamente."),
    );
  } finally {
    esconderLoading();
  }
}

/* ---------------------------------------------------------------------
   4. VALIDAÇÃO
   --------------------------------------------------------------------- */
function validarFormulario() {
  const emailValido = validarEmail(campoEmail.value.trim());
  const senhaValida = validarSenha(campoSenha.value);

  if (!emailValido) {
    mostrarErro(campoEmail, erroEmail, "Informe um e-mail válido.");
  } else {
    limparErro(campoEmail, erroEmail);
  }

  if (!senhaValida) {
    mostrarErro(
      campoSenha,
      erroSenha,
      "A senha deve ter pelo menos 6 caracteres.",
    );
  } else {
    limparErro(campoSenha, erroSenha);
  }

  return emailValido && senhaValida;
}

function validarEmail(email) {
  if (!email) return false;
  const padraoEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return padraoEmail.test(email);
}

function validarSenha(senha) {
  return typeof senha === "string" && senha.length >= 6;
}

/* ---------------------------------------------------------------------
   5. MENSAGENS DE ERRO (por campo)
   --------------------------------------------------------------------- */
function mostrarErro(campoInput, elementoErro, mensagem) {
  elementoErro.textContent = mensagem;
  campoInput.parentElement.classList.add("campo-invalido");
}

function limparErro(campoInput, elementoErro) {
  elementoErro.textContent = "";
  campoInput.parentElement.classList.remove("campo-invalido");
}

/* ---------------------------------------------------------------------
   6. ALERTA GERAL DO FORMULÁRIO
   --------------------------------------------------------------------- */
function mostrarAlertaFormulario(mensagem) {
  alertaFormulario.textContent = mensagem;
  alertaFormulario.classList.add("visivel");
}

function esconderAlertaFormulario() {
  alertaFormulario.textContent = "";
  alertaFormulario.classList.remove("visivel");
}

/* ---------------------------------------------------------------------
   7. ESTADO DE CARREGAMENTO
   --------------------------------------------------------------------- */
function mostrarLoading() {
  btnEntrar.classList.add("carregando");
  btnEntrar.disabled = true;
}

function esconderLoading() {
  btnEntrar.classList.remove("carregando");
  btnEntrar.disabled = false;
}

/* ---------------------------------------------------------------------
   8. MOSTRAR/ESCONDER SENHA
   --------------------------------------------------------------------- */
function alternarVisibilidadeSenha() {
  const visivel = campoSenha.getAttribute("type") === "text";
  campoSenha.setAttribute("type", visivel ?"password" : "text");

  const icone = btnAlternarSenha.querySelector("i");
  icone.classList.toggle("fa-eye", visivel);
  icone.classList.toggle("fa-eye-slash", !visivel);

  btnAlternarSenha.setAttribute(
    "aria-label",
    visivel ?"Mostrar senha" : "Esconder senha",
  );
}

/* ---------------------------------------------------------------------
   9. "LEMBRAR DE MIM"
   --------------------------------------------------------------------- */
function salvarLembrarUsuario() {
  if (checkboxLembrar.checked) {
    localStorage.setItem("portaCerta_emailLembrado", campoEmail.value.trim());
  } else {
    localStorage.removeItem("portaCerta_emailLembrado");
  }
}

function carregarUsuarioSalvo() {
  const emailLembrado = localStorage.getItem("portaCerta_emailLembrado");
  if (emailLembrado) {
    campoEmail.value = emailLembrado;
    checkboxLembrar.checked = true;
  }
}

/* ---------------------------------------------------------------------
   10. "ESQUECI MINHA SENHA"
   --------------------------------------------------------------------- */
function aoClicarEsqueciSenha(evento) {
  evento.preventDefault();
  window.location.href = "../esqueci-senha/index.html";
}

/* ---------------------------------------------------------------------
   10.1 "NÃO TENHO UMA CONTA"
   --------------------------------------------------------------------- */
function aoClicarNaoTenhoConta() {
  // pages/login/index.html -> pages/cadastro/index.html
  window.location.href = "../cadastro/index.html";
}

/* ---------------------------------------------------------------------
   11. REDIRECIONAMENTO
   --------------------------------------------------------------------- */
function redirecionarDashboard() {
  const usuario = obterUsuario();

  if (usuario?.termos_pendentes) {
    window.location.href = "../privacidade/aceite/index.html";
    return;
  }

  const retornoAgendamento = localStorage.getItem("portaCerta_redirectAfterLogin");

  if (
    retornoAgendamento &&
    retornoAgendamento.startsWith(window.location.origin)
  ) {
    localStorage.removeItem("portaCerta_redirectAfterLogin");
    window.location.href = retornoAgendamento;
    return;
  }

  window.location.href = obterRotaPorPerfil(usuario?.perfil);
}

function obterRotaPorPerfil(perfil) {
  const perfilNormalizado = String(perfil || "")
    .trim()
    .toLowerCase();

  if (perfilNormalizado === "admin") {
    return resolvePath("pages/dashboard-admin/index.html");
  }

  if (perfilNormalizado === "proprietario") {
    return resolvePath("pages/dashboard-proprietario/index.html");
  }

  if (perfilNormalizado === "locatario") {
    return resolvePath("pages/dashboard-locatario/index.html");
  }

  if (perfilNormalizado === "parceiro") {
    return resolvePath("index.html");
  }

  return resolvePath("pages/dashboard-usuario/index.html");
}

/* ---------------------------------------------------------------------
   12. TOKEN E USUÁRIO (localStorage)
   --------------------------------------------------------------------- */
function salvarToken(token) {
  localStorage.setItem("token", token);
}

function obterToken() {
  return localStorage.getItem("token");
}

function removerToken() {
  localStorage.removeItem("token");
}

function salvarUsuario(usuario) {
  localStorage.setItem("usuario", JSON.stringify(usuario));
}

function obterUsuario() {
  const usuario = localStorage.getItem("usuario");
  return usuario ?JSON.parse(usuario) : null;
}

function removerUsuario() {
  localStorage.removeItem("usuario");
}

/* ---------------------------------------------------------------------
   13. INTEGRAÇÃO COM BACKEND
   ================================
   POST /api/usuarios/login
   ================================
   Retorna:
   { sucesso: boolean, token, usuario } — sucesso
   { credenciaisInvalidas: true } — email ou senha incorretos
   Lança erro em caso de falha de rede ou erro do servidor.
   --------------------------------------------------------------------- */
async function realizarLogin() {
  try {
    const resposta = await fetch(`${API_URL}/api/usuarios/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: campoEmail.value.trim(),
        senha: campoSenha.value,
      }),
    });

    if (resposta.status === 429) {
      const dados = await resposta.json().catch(() => ({}));
      return {
        muitasTentativas: true,
        mensagem:
          dados.mensagem ||
          "Muitas tentativas de login. Aguarde alguns instantes.",
      };
    }

    if (resposta.status === 401) {
      return { credenciaisInvalidas: true };
    }

    if (!resposta.ok) {
      throw new Error("Nao foi possivel entrar agora. Tente novamente.");
    }

    const dados = await resposta.json();

    if (!dados.sucesso) {
      return { credenciaisInvalidas: true };
    }

    return dados;
  } catch (erro) {
    throw erro;
  }
}

/* ---------------------------------------------------------------------
   14. INICIALIZAÇÃO
   --------------------------------------------------------------------- */
window.addEventListener("load", inicializarLogin);
