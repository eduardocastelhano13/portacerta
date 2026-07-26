/* =========================================================================
   PORTA CERTA — Tela de Cadastro — cadastro.js (JavaScript puro)
   Integrado exclusivamente ao endpoint POST /api/usuarios/cadastro.
   Nenhuma regra de negócio, controller, repository ou rota foi alterada.
   ========================================================================= */

const API_URL = window.PortaCertaConfig.API_URL;
const resolvePath = window.PortaCertaConfig.resolvePath;
const publicErrorMessage = window.PortaCertaConfig.getPublicErrorMessage;

/* ---------------------------------------------------------------------
   1. REFERÊNCIAS DO DOM
   --------------------------------------------------------------------- */
const formCadastro = document.getElementById("formCadastro");

const campoNome = document.getElementById("nome");
const campoEmail = document.getElementById("email");
const campoTelefone = document.getElementById("telefone");
const campoCpf = document.getElementById("cpf");
const campoSenha = document.getElementById("senha");
const campoConfirmarSenha = document.getElementById("confirmarSenha");
const campoPerfil = document.getElementById("perfil");
const campoAceitouTermos = document.getElementById("aceitouTermos");
const campoAceitouMarketing = document.getElementById("aceitouMarketing");
const consentTermosField = document.getElementById("consentTermosField");

const erroNome = document.getElementById("erroNome");
const erroEmail = document.getElementById("erroEmail");
const erroTelefone = document.getElementById("erroTelefone");
const erroCpf = document.getElementById("erroCpf");
const erroSenha = document.getElementById("erroSenha");
const erroConfirmarSenha = document.getElementById("erroConfirmarSenha");
const erroTermos = document.getElementById("erroTermos");

const btnCadastrar = document.getElementById("btnCadastrar");
const btnAlternarSenha = document.getElementById("btnAlternarSenha");
const btnAlternarConfirmarSenha = document.getElementById(
  "btnAlternarConfirmarSenha",
);
const btnJaTenhoConta = document.getElementById("btnJaTenhoConta");
const alertaFormulario = document.getElementById("alertaFormulario");

/* ---------------------------------------------------------------------
   2. INICIALIZAÇÃO
   --------------------------------------------------------------------- */
function inicializarCadastro() {
  definirAnoRodape();
  configurarEventos();
}

function definirAnoRodape() {
  const anoAtual = new Date().getFullYear();
  document.querySelectorAll("#anoAtual, #anoAtualRodape").forEach((el) => {
    el.textContent = anoAtual;
  });
}

function configurarEventos() {
  formCadastro.addEventListener("submit", aoEnviarFormulario);

  campoNome.addEventListener("input", () => limparErro(campoNome, erroNome));
  campoEmail.addEventListener("input", () => limparErro(campoEmail, erroEmail));
  campoTelefone.addEventListener("input", () =>
    limparErro(campoTelefone, erroTelefone),
  );
  campoCpf.addEventListener("input", () => limparErro(campoCpf, erroCpf));
  campoSenha.addEventListener("input", () => limparErro(campoSenha, erroSenha));
  campoConfirmarSenha.addEventListener("input", () =>
    limparErro(campoConfirmarSenha, erroConfirmarSenha),
  );
  campoAceitouTermos?.addEventListener("change", limparErroTermos);

  btnAlternarSenha.addEventListener("click", () =>
    alternarVisibilidadeSenha(campoSenha, btnAlternarSenha),
  );
  btnAlternarConfirmarSenha.addEventListener("click", () =>
    alternarVisibilidadeSenha(campoConfirmarSenha, btnAlternarConfirmarSenha),
  );

  btnJaTenhoConta.addEventListener("click", aoClicarJaTenhoConta);
}

/* ---------------------------------------------------------------------
   3. ENVIO DO FORMULÁRIO
   --------------------------------------------------------------------- */
async function aoEnviarFormulario(evento) {
  evento.preventDefault();
  esconderAlertaFormulario();

  const formularioValido = validarFormulario();
  if (!formularioValido) return;

  mostrarLoading();

  try {
    const resultado = await realizarCadastro();

    if (resultado.sucesso) {
      mostrarAlertaFormulario(
        resultado.mensagem || "Usuário cadastrado com sucesso!",
        "sucesso",
      );
      formCadastro.reset();
      setTimeout(redirecionarLogin, 2000);
      return;
    }

    mostrarAlertaFormulario(
      resultado.mensagem || "Não foi possível realizar o cadastro.",
    );
  } catch (erro) {
    mostrarAlertaFormulario(
      publicErrorMessage(erro, "Nao foi possivel concluir o cadastro."),
    );
  } finally {
    esconderLoading();
  }
}

/* ---------------------------------------------------------------------
   4. VALIDAÇÃO
   --------------------------------------------------------------------- */
function validarFormulario() {
  const nomeValido = validarNome(campoNome.value.trim());
  const emailValido = validarEmail(campoEmail.value.trim());
  const telefoneValido = validarTelefone(campoTelefone.value.trim());
  const cpfValido = validarCPF(campoCpf.value.trim());
  const senhaValida = validarSenha(campoSenha.value);
  const confirmacaoValida = validarConfirmarSenha(
    campoSenha.value,
    campoConfirmarSenha.value,
  );
  const termosAceitos = Boolean(campoAceitouTermos?.checked);

  nomeValido
    ?limparErro(campoNome, erroNome)
    : mostrarErro(campoNome, erroNome, "Informe seu nome completo.");

  emailValido
    ?limparErro(campoEmail, erroEmail)
    : mostrarErro(campoEmail, erroEmail, "Informe um e-mail válido.");

  telefoneValido
    ?limparErro(campoTelefone, erroTelefone)
    : mostrarErro(campoTelefone, erroTelefone, "Informe um telefone válido.");

  cpfValido
    ?limparErro(campoCpf, erroCpf)
    : mostrarErro(campoCpf, erroCpf, "Informe um CPF válido.");

  senhaValida
    ?limparErro(campoSenha, erroSenha)
    : mostrarErro(
        campoSenha,
        erroSenha,
        "A senha deve ter pelo menos 8 caracteres, uma letra maiúscula, uma letra minúscula e um número.",
      );

  confirmacaoValida
    ?limparErro(campoConfirmarSenha, erroConfirmarSenha)
    : mostrarErro(
        campoConfirmarSenha,
        erroConfirmarSenha,
        "As senhas não coincidem.",
      );

  termosAceitos
    ? limparErroTermos()
    : mostrarErroTermos(
        "E necessario aceitar os Termos de Uso e a Politica de Privacidade para criar sua conta.",
      );

  return (
    nomeValido &&
    emailValido &&
    telefoneValido &&
    cpfValido &&
    senhaValida &&
    confirmacaoValida &&
    termosAceitos
  );
}

function validarNome(nome) {
  return typeof nome === "string" && nome.trim().length > 0;
}

function validarEmail(email) {
  if (!email) return false;
  const padraoEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return padraoEmail.test(email);
}

function validarTelefone(telefone) {
  const apenasNumeros = telefone.replace(/\D/g, "");
  return apenasNumeros.length >= 10 && apenasNumeros.length <= 11;
}

function validarCPF(cpf) {
  const numeros = cpf.replace(/\D/g, "");
  if (numeros.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(numeros)) return false;

  let soma = 0;
  for (let i = 0; i < 9; i++) {
    soma += parseInt(numeros.charAt(i), 10) * (10 - i);
  }
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(numeros.charAt(9), 10)) return false;

  soma = 0;
  for (let i = 0; i < 10; i++) {
    soma += parseInt(numeros.charAt(i), 10) * (11 - i);
  }
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(numeros.charAt(10), 10)) return false;

  return true;
}

function validarSenha(senha) {
  return (
    typeof senha === "string" &&
    senha.length >= 8 &&
    /[A-Z]/.test(senha) &&
    /[a-z]/.test(senha) &&
    /\d/.test(senha)
  );
}

function validarConfirmarSenha(senha, confirmarSenha) {
  return senha.length > 0 && senha === confirmarSenha;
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

function mostrarErroTermos(mensagem) {
  if (erroTermos) erroTermos.textContent = mensagem;
  consentTermosField?.classList.add("consent-invalid");
}

function limparErroTermos() {
  if (erroTermos) erroTermos.textContent = "";
  consentTermosField?.classList.remove("consent-invalid");
}

/* ---------------------------------------------------------------------
   6. ALERTA GERAL DO FORMULÁRIO
   --------------------------------------------------------------------- */
function mostrarAlertaFormulario(mensagem, tipo = "erro") {
  alertaFormulario.textContent = mensagem;
  alertaFormulario.classList.toggle("visivel-sucesso", tipo === "sucesso");
  alertaFormulario.classList.add("visivel");
}

function esconderAlertaFormulario() {
  alertaFormulario.textContent = "";
  alertaFormulario.classList.remove("visivel", "visivel-sucesso");
}

/* ---------------------------------------------------------------------
   7. ESTADO DE CARREGAMENTO
   --------------------------------------------------------------------- */
function mostrarLoading() {
  btnCadastrar.classList.add("carregando");
  btnCadastrar.disabled = true;
}

function esconderLoading() {
  btnCadastrar.classList.remove("carregando");
  btnCadastrar.disabled = false;
}

/* ---------------------------------------------------------------------
   8. MOSTRAR/ESCONDER SENHA
   --------------------------------------------------------------------- */
function alternarVisibilidadeSenha(campoInput, botao) {
  const visivel = campoInput.getAttribute("type") === "text";
  campoInput.setAttribute("type", visivel ?"password" : "text");

  const icone = botao.querySelector("i");
  icone.classList.toggle("fa-eye", visivel);
  icone.classList.toggle("fa-eye-slash", !visivel);

  botao.setAttribute(
    "aria-label",
    visivel ?"Mostrar senha" : "Esconder senha",
  );
}

/* ---------------------------------------------------------------------
   9. "JÁ TENHO UMA CONTA"
   --------------------------------------------------------------------- */
function aoClicarJaTenhoConta() {
  redirecionarLogin();
}

/* ---------------------------------------------------------------------
   10. REDIRECIONAMENTO
   --------------------------------------------------------------------- */
function redirecionarLogin() {
  window.location.href = resolvePath("pages/login/index.html");
}

/* ---------------------------------------------------------------------
   11. MONTAGEM DO PAYLOAD (regras por perfil)
   --------------------------------------------------------------------- */
function montarPayloadCadastro() {
  const perfil = campoPerfil.value;

  return {
    nome: campoNome.value.trim(),
    email: campoEmail.value.trim(),
    senha: campoSenha.value,
    telefone: campoTelefone.value.trim(),
    cpf: campoCpf.value.replace(/\D/g, ""),
    perfil,
    aceitou_termos: Boolean(campoAceitouTermos?.checked),
    aceitou_marketing: Boolean(campoAceitouMarketing?.checked),

    proprietario: perfil === "proprietario",
    locatario: perfil === "locatario",
  };
}

/* ---------------------------------------------------------------------
   12. INTEGRAÇÃO COM BACKEND
   ================================
   POST /api/usuarios/cadastro
   ================================
   Retorna:
   { sucesso: true, mensagem, id } — cadastro concluído
   { sucesso: false, mensagem } — erro de negócio (e-mail/CPF já cadastrado etc.)
   Lança erro em caso de falha de rede ou erro do servidor.
   --------------------------------------------------------------------- */
async function realizarCadastro() {
  try {
    const resposta = await fetch(`${API_URL}/api/usuarios/cadastro`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(montarPayloadCadastro()),
    });

    const dados = await resposta.json().catch(() => null);

    if (!resposta.ok) {
      if (resposta.status === 429) {
        return {
          sucesso: false,
          mensagem:
            dados?.mensagem ||
            "Muitas tentativas de cadastro. Aguarde alguns instantes.",
        };
      }

      if (dados && dados.mensagem) {
        return {
          sucesso: false,
          mensagem: publicErrorMessage(
            dados.mensagem,
            "Nao foi possivel realizar o cadastro.",
          ),
        };
      }
      return {
        sucesso: false,
        mensagem: "Nao foi possivel realizar o cadastro.",
      };
    }

    return dados;
  } catch (erro) {
    throw new Error(
      publicErrorMessage(erro, "Nao foi possivel concluir o cadastro."),
    );
  }
}

/* ---------------------------------------------------------------------
   13. INICIALIZAÇÃO
   --------------------------------------------------------------------- */
window.addEventListener("load", inicializarCadastro);
