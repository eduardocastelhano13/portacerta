/* =========================================================================
   PORTA CERTA - Tela de Cadastro - cadastro.js (JavaScript puro)
   Integrado exclusivamente ao endpoint POST /api/usuarios/cadastro.
   Nenhuma regra de negocio, controller, repository ou rota foi alterada.
   ========================================================================= */

var configPortaCerta = window.PortaCertaConfig || {};
var resolvePath =
  configPortaCerta.resolvePath ||
  window.resolvePortaCertaPath ||
  function resolverCaminhoPadrao(path) {
    return "../../" + String(path || "").replace(/^\/+/, "");
  };
var publicErrorMessage =
  configPortaCerta.getPublicErrorMessage ||
  window.getPortaCertaPublicErrorMessage ||
  function mensagemPublicaPadrao(value, fallback) {
    if (value && typeof value === "object") {
      return value.mensagem || value.message || fallback;
    }

    return value || fallback;
  };

window.addEventListener("error", function registrarErroGlobalCadastro(event) {
  console.error("Erro global no cadastro:", {
    mensagem: event.message,
    arquivo: event.filename,
    linha: event.lineno,
    coluna: event.colno
  });
});

window.addEventListener(
  "unhandledrejection",
  function registrarPromiseRejeitadaCadastro(event) {
    console.error("Promise rejeitada no cadastro:", event.reason);
  }
);

/* ---------------------------------------------------------------------
   1. REFERENCIAS DO DOM
   --------------------------------------------------------------------- */
var formCadastro =
  document.getElementById("form-cadastro") ||
  document.getElementById("formCadastro");

var campoNome = document.getElementById("nome");
var campoEmail = document.getElementById("email");
var campoTelefone = document.getElementById("telefone");
var campoCpf = document.getElementById("cpf");
var campoSenha = document.getElementById("senha");
var campoConfirmarSenha = document.getElementById("confirmarSenha");
var campoPerfil = document.getElementById("perfil");
var campoAceitouTermos = document.getElementById("aceitouTermos");
var campoAceitouMarketing = document.getElementById("aceitouMarketing");
var consentTermosField = document.getElementById("consentTermosField");

var erroNome = document.getElementById("erroNome");
var erroEmail = document.getElementById("erroEmail");
var erroTelefone = document.getElementById("erroTelefone");
var erroCpf = document.getElementById("erroCpf");
var erroSenha = document.getElementById("erroSenha");
var erroConfirmarSenha = document.getElementById("erroConfirmarSenha");
var erroTermos = document.getElementById("erroTermos");

var btnCadastrar = document.getElementById("btnCadastrar");
var btnAlternarSenha = document.getElementById("btnAlternarSenha");
var btnAlternarConfirmarSenha = document.getElementById(
  "btnAlternarConfirmarSenha"
);
var btnJaTenhoConta = document.getElementById("btnJaTenhoConta");
var alertaFormulario = document.getElementById("alertaFormulario");

/* ---------------------------------------------------------------------
   2. INICIALIZACAO
   --------------------------------------------------------------------- */
function inicializarCadastro() {
  definirAnoRodape();
  configurarEventos();
  limparServiceWorkersECaches();
}

function definirAnoRodape() {
  var anoAtual = new Date().getFullYear();
  var elementosAno = document.querySelectorAll("#anoAtual, #anoAtualRodape");

  Array.prototype.forEach.call(elementosAno, function atualizarAno(el) {
    el.textContent = anoAtual;
  });
}

function configurarEventos() {
  if (!formCadastro || formCadastro.__portaCertaCadastroConfigurado) return;

  formCadastro.__portaCertaCadastroConfigurado = true;
  formCadastro.addEventListener("submit", aoEnviarFormulario);

  campoNome.addEventListener("input", function limparNome() {
    limparErro(campoNome, erroNome);
  });
  campoEmail.addEventListener("input", function limparEmail() {
    limparErro(campoEmail, erroEmail);
  });
  campoTelefone.addEventListener("input", function limparTelefone() {
    limparErro(campoTelefone, erroTelefone);
  });
  campoCpf.addEventListener("input", function limparCpf() {
    limparErro(campoCpf, erroCpf);
  });
  campoSenha.addEventListener("input", function limparSenha() {
    limparErro(campoSenha, erroSenha);
  });
  campoConfirmarSenha.addEventListener("input", function limparConfirmacao() {
    limparErro(campoConfirmarSenha, erroConfirmarSenha);
  });

  if (campoAceitouTermos) {
    campoAceitouTermos.addEventListener("change", limparErroTermos);
  }

  btnAlternarSenha.addEventListener("click", function alternarSenha() {
    alternarVisibilidadeSenha(campoSenha, btnAlternarSenha);
  });
  btnAlternarConfirmarSenha.addEventListener(
    "click",
    function alternarConfirmacaoSenha() {
      alternarVisibilidadeSenha(campoConfirmarSenha, btnAlternarConfirmarSenha);
    }
  );

  btnJaTenhoConta.addEventListener("click", aoClicarJaTenhoConta);
}

/* ---------------------------------------------------------------------
   3. ENVIO DO FORMULARIO
   --------------------------------------------------------------------- */
function aoEnviarFormulario(evento) {
  evento.preventDefault();
  esconderAlertaFormulario();

  if (btnCadastrar.disabled) return;

  if (!validarFormulario()) return;

  mostrarLoading();

  realizarCadastro()
    .then(function tratarResultadoCadastro(resultado) {
      if (resultado && resultado.sucesso) {
        mostrarAlertaFormulario(
          resultado.mensagem || "Conta cadastrada com sucesso!",
          "sucesso"
        );
        formCadastro.reset();
        setTimeout(redirecionarLogin, 2000);
        return;
      }

      mostrarAlertaFormulario(
        (resultado && resultado.mensagem) ||
          "N\u00e3o foi poss\u00edvel realizar o cadastro."
      );
    })
    .catch(tratarErroCadastro)
    .then(esconderLoading, function tratarFalhaNoTratamento(erro) {
      console.error("Erro inesperado ao finalizar cadastro:", erro);
      esconderLoading();
    });
}

function tratarErroCadastro(erro) {
  var API_URL = obterApiUrl();

  console.error("Falha no cadastro:", {
    error: erro,
    name: erro && erro.name,
    message: erro && erro.message,
    stack: erro && erro.stack,
    apiUrl: API_URL,
    online: navigator.onLine,
    userAgent: navigator.userAgent
  });

  if (!navigator.onLine) {
    mostrarAlertaFormulario("Sem conex\u00e3o com a internet. Verifique sua rede.");
    return;
  }

  if (erro && erro.name === "ApiUrlAusenteError") {
    mostrarAlertaFormulario(
      "N\u00e3o foi poss\u00edvel conectar ao servidor. Atualize a p\u00e1gina e tente novamente."
    );
    return;
  }

  if (erro instanceof TypeError) {
    mostrarAlertaFormulario(
      "N\u00e3o foi poss\u00edvel conectar ao servidor. Tente novamente."
    );
    return;
  }

  mostrarAlertaFormulario(
    (erro && erro.message) || "N\u00e3o foi poss\u00edvel concluir o cadastro."
  );
}

/* ---------------------------------------------------------------------
   4. VALIDACAO
   --------------------------------------------------------------------- */
function validarFormulario() {
  var nomeValido = validarNome(campoNome.value.trim());
  var emailValido = validarEmail(campoEmail.value.trim());
  var telefoneValido = validarTelefone(campoTelefone.value.trim());
  var cpfValido = validarCPF(campoCpf.value.trim());
  var senhaValida = validarSenha(campoSenha.value);
  var confirmacaoValida = validarConfirmarSenha(
    campoSenha.value,
    campoConfirmarSenha.value
  );
  var termosAceitos = Boolean(campoAceitouTermos && campoAceitouTermos.checked);

  if (nomeValido) {
    limparErro(campoNome, erroNome);
  } else {
    mostrarErro(campoNome, erroNome, "Informe seu nome completo.");
  }

  if (emailValido) {
    limparErro(campoEmail, erroEmail);
  } else {
    mostrarErro(campoEmail, erroEmail, "Informe um e-mail v\u00e1lido.");
  }

  if (telefoneValido) {
    limparErro(campoTelefone, erroTelefone);
  } else {
    mostrarErro(campoTelefone, erroTelefone, "Informe um telefone v\u00e1lido.");
  }

  if (cpfValido) {
    limparErro(campoCpf, erroCpf);
  } else {
    mostrarErro(campoCpf, erroCpf, "Informe um CPF v\u00e1lido.");
  }

  if (senhaValida) {
    limparErro(campoSenha, erroSenha);
  } else {
    mostrarErro(
      campoSenha,
      erroSenha,
      "A senha deve ter pelo menos 8 caracteres, uma letra mai\u00fascula, uma letra min\u00fascula e um n\u00famero."
    );
  }

  if (confirmacaoValida) {
    limparErro(campoConfirmarSenha, erroConfirmarSenha);
  } else {
    mostrarErro(
      campoConfirmarSenha,
      erroConfirmarSenha,
      "As senhas n\u00e3o coincidem."
    );
  }

  if (termosAceitos) {
    limparErroTermos();
  } else {
    mostrarErroTermos(
      "\u00c9 necess\u00e1rio aceitar os Termos de Uso e a Pol\u00edtica de Privacidade para criar sua conta."
    );
  }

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
  var padraoEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return Boolean(email) && padraoEmail.test(email);
}

function validarTelefone(telefone) {
  var apenasNumeros = telefone.replace(/\D/g, "");
  return apenasNumeros.length >= 10 && apenasNumeros.length <= 11;
}

function validarCPF(cpf) {
  var numeros = cpf.replace(/\D/g, "");
  var soma = 0;
  var resto = 0;
  var i = 0;

  if (numeros.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(numeros)) return false;

  for (i = 0; i < 9; i += 1) {
    soma += parseInt(numeros.charAt(i), 10) * (10 - i);
  }

  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(numeros.charAt(9), 10)) return false;

  soma = 0;
  for (i = 0; i < 10; i += 1) {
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
   5. MENSAGENS DE ERRO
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
  if (consentTermosField) {
    consentTermosField.classList.add("consent-invalid");
  }
}

function limparErroTermos() {
  if (erroTermos) erroTermos.textContent = "";
  if (consentTermosField) {
    consentTermosField.classList.remove("consent-invalid");
  }
}

/* ---------------------------------------------------------------------
   6. ALERTA GERAL DO FORMULARIO
   --------------------------------------------------------------------- */
function mostrarAlertaFormulario(mensagem, tipo) {
  var tipoAlerta = tipo || "erro";

  alertaFormulario.textContent = mensagem;
  alertaFormulario.classList.toggle("visivel-sucesso", tipoAlerta === "sucesso");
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
  var textoBotao = btnCadastrar.querySelector(".btn-entrar-texto");

  btnCadastrar.classList.add("carregando");
  btnCadastrar.disabled = true;
  btnCadastrar.setAttribute("aria-busy", "true");

  if (textoBotao) textoBotao.textContent = "Cadastrando...";
}

function esconderLoading() {
  var textoBotao = btnCadastrar.querySelector(".btn-entrar-texto");

  btnCadastrar.classList.remove("carregando");
  btnCadastrar.disabled = false;
  btnCadastrar.removeAttribute("aria-busy");

  if (textoBotao) textoBotao.textContent = "Cadastrar";
}

/* ---------------------------------------------------------------------
   8. MOSTRAR/ESCONDER SENHA
   --------------------------------------------------------------------- */
function alternarVisibilidadeSenha(campoInput, botao) {
  var visivel = campoInput.getAttribute("type") === "text";
  var icone = botao.querySelector("i");

  campoInput.setAttribute("type", visivel ? "password" : "text");
  icone.classList.toggle("fa-eye", visivel);
  icone.classList.toggle("fa-eye-slash", !visivel);
  botao.setAttribute("aria-label", visivel ? "Mostrar senha" : "Esconder senha");
}

/* ---------------------------------------------------------------------
   9. JA TENHO UMA CONTA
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
   11. MONTAGEM DO PAYLOAD
   --------------------------------------------------------------------- */
function montarPayloadCadastro() {
  return {
    nome: campoNome.value.trim(),
    email: campoEmail.value.trim().toLowerCase(),
    telefone: campoTelefone.value.replace(/\D/g, ""),
    cpf: campoCpf.value.replace(/\D/g, ""),
    senha: campoSenha.value,
    perfil: campoPerfil.value,
    aceitou_termos: Boolean(campoAceitouTermos && campoAceitouTermos.checked),
    aceitou_marketing: Boolean(
      campoAceitouMarketing && campoAceitouMarketing.checked
    )
  };
}

/* ---------------------------------------------------------------------
   12. INTEGRACAO COM BACKEND
   --------------------------------------------------------------------- */
function realizarCadastro() {
  var API_URL = obterApiUrl();
  var destino = "";

  if (!API_URL) {
    return Promise.reject(criarErroApiUrlAusente());
  }

  if (typeof window.fetch !== "function") {
    return Promise.reject(new TypeError("Fetch indispon\u00edvel neste navegador."));
  }

  destino = API_URL + "/api/usuarios/cadastro";

  console.log("Enviando cadastro...", {
    destino: destino,
    navegador: navigator.userAgent
  });

  return fetch(destino, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify(montarPayloadCadastro()),
    cache: "no-store"
  }).then(function processarResposta(resposta) {
    var contentType = resposta.headers.get("content-type") || "";
    var leituraResposta = null;

    console.log("Resposta do cadastro", {
      status: resposta.status,
      ok: resposta.ok
    });
    console.log(resposta.status);

    if (contentType.indexOf("application/json") >= 0) {
      leituraResposta = resposta.json();
    } else {
      leituraResposta = resposta.text().then(function montarRespostaTexto(texto) {
        return texto ? { mensagem: texto } : null;
      });
    }

    return leituraResposta.then(function finalizarResposta(dados) {
      if (!resposta.ok) {
        console.error("Cadastro retornou erro do backend:", {
          status: resposta.status,
          resposta: dados
        });

        if (resposta.status === 429) {
          return {
            sucesso: false,
            mensagem:
              (dados && dados.mensagem) ||
              "Muitas tentativas de cadastro. Aguarde alguns instantes."
          };
        }

        if (dados && dados.mensagem) {
          return {
            sucesso: false,
            mensagem: publicErrorMessage(
              dados.mensagem,
              "N\u00e3o foi poss\u00edvel realizar o cadastro."
            )
          };
        }

        return {
          sucesso: false,
          mensagem: "N\u00e3o foi poss\u00edvel realizar o cadastro."
        };
      }

      return dados;
    });
  });
}

function criarErroApiUrlAusente() {
  var erroApiUrl = new Error(
    "N\u00e3o foi poss\u00edvel conectar ao servidor. Atualize a p\u00e1gina e tente novamente."
  );
  erroApiUrl.name = "ApiUrlAusenteError";
  return erroApiUrl;
}

function obterApiUrl() {
  return (
    (window.PortaCertaConfig && window.PortaCertaConfig.API_URL) ||
    window.API_URL ||
    ""
  );
}

function limparServiceWorkersECaches() {
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
    navigator.serviceWorker
      .getRegistrations()
      .then(function cancelarRegistros(registros) {
        registros.forEach(function cancelarRegistro(registro) {
          registro.unregister();
        });
      })
      .catch(function registrarFalhaServiceWorker(erro) {
        console.warn("Nao foi possivel remover Service Worker:", erro);
      });
  }

  if (window.caches && window.caches.keys) {
    window.caches
      .keys()
      .then(function limparCaches(chaves) {
        chaves.forEach(function limparCache(chave) {
          window.caches.delete(chave);
        });
      })
      .catch(function registrarFalhaCache(erro) {
        console.warn("Nao foi possivel limpar caches do site:", erro);
      });
  }
}

/* ---------------------------------------------------------------------
   13. INICIALIZACAO
   --------------------------------------------------------------------- */
if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", inicializarCadastro);
} else {
  inicializarCadastro();
}
