const usuarioRepository = require("../repositories/usuario.repository");
const proprietarioRepository = require("../repositories/proprietarios.repository");
const locatarioRepository = require("../repositories/locatarios.repository");
const privacidadeService = require("../services/privacidade.service");
const bcrypt = require("bcrypt");
const fs = require("fs");
const path = require("path");
const {
  normalizarTexto,
  normalizarEmail,
  somenteDigitos,
  emailValido,
  senhaForte,
  normalizarPerfilPublico,
  obterBcryptRounds,
} = require("../utils/security");
const { arquivoPareceImagem } = require("../utils/fileSecurity");
const logger = require("../utils/logger");
const { publicErrorMessage } = require("../utils/publicErrors");

function getBaseUrl(req) {
  return `${req.protocol}://${req.get("host")}`;
}

function normalizarUrlArquivo(req, url) {
  const rawUrl = String(url || "").trim().replace(/\\/g, "/");

  if (!rawUrl) return null;
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  if (rawUrl.startsWith("/uploads/")) return `${getBaseUrl(req)}${rawUrl}`;
  if (rawUrl.startsWith("uploads/")) return `${getBaseUrl(req)}/${rawUrl}`;

  return rawUrl;
}

function normalizarUsuario(req, usuario) {
  if (!usuario) return usuario;

  const fotoUrl = normalizarUrlArquivo(req, usuario.foto_url);

  return {
    ...usuario,
    foto_url: fotoUrl,
    foto_perfil: fotoUrl,
  };
}

function removerArquivoLocal(url) {
  const rawUrl = String(url || "").trim().replace(/\\/g, "/");

  if (!rawUrl || /^https?:\/\//i.test(rawUrl)) return;
  if (!rawUrl.startsWith("/uploads/perfis/")) return;

  const baseDir = path.resolve(__dirname, "..", "uploads", "perfis");
  const caminho = path.resolve(baseDir, path.basename(rawUrl));

  if (!caminho.startsWith(`${baseDir}${path.sep}`)) return;

  if (fs.existsSync(caminho)) {
    try {
      fs.unlinkSync(caminho);
    } catch (error) {
      logger.warn("Nao foi possivel remover foto antiga.", error);
    }
  }
}

function dadosPerfilPermitidos(body, fallback = {}) {
  return {
    nome: normalizarTexto(body?.nome ?? fallback.nome, 120),
    email: normalizarEmail(body?.email ?? fallback.email),
    telefone: somenteDigitos(body?.telefone ?? fallback.telefone, 11),
    cpf: somenteDigitos(body?.cpf ?? fallback.cpf, 11),
  };
}

function perfilValidoParaAdmin(perfil) {
  return ["usuario", "proprietario", "locatario", "admin"].includes(
    String(perfil || "").trim().toLowerCase(),
  );
}

async function cadastrar(req, res) {
  try {
    const perfil = normalizarPerfilPublico(req.body?.perfil);
    const consentimento =
      await privacidadeService.montarConsentimentoCadastro(req);

    if (!perfil) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Perfil invÃ¡lido para cadastro pÃºblico.",
      });
    }

    const dados = {
      ...dadosPerfilPermitidos(req.body),
      senha: req.body?.senha,
      perfil,
      ...consentimento,
    };

    if (
      !dados.nome ||
      !emailValido(dados.email) ||
      !senhaForte(dados.senha) ||
      dados.telefone.length < 10 ||
      dados.cpf.length !== 11
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem:
          "Dados invÃ¡lidos. Verifique nome, e-mail, telefone, CPF e senha.",
      });
    }

    const resultado = await usuarioRepository.cadastrar(dados);
    const usuarioId = resultado.id;

    if (perfil === "proprietario") {
      await proprietarioRepository.criar(usuarioId);
    }

    if (perfil === "locatario") {
      await locatarioRepository.criar(usuarioId);
    }

    await privacidadeService.registrarLog(req, usuarioId, "cadastro");
    await privacidadeService.registrarLog(req, usuarioId, "aceite_termos");

    return res.status(201).json({
      sucesso: true,
      mensagem: "UsuÃ¡rio cadastrado com sucesso!",
      id: usuarioId,
    });
  } catch (error) {
    logger.error("Erro ao cadastrar usuario.", error);
    const duplicado = error?.code === "ER_DUP_ENTRY";

    return res.status(error.status || (duplicado ?409 : 500)).json({
      sucesso: false,
      mensagem: duplicado
        ?"E-mail ou CPF jÃ¡ cadastrado."
        : error.status
          ? publicErrorMessage(error, "Nao foi possivel concluir o cadastro.")
          : "Nao foi possivel concluir o cadastro.",
    });
  }
}

async function login(req, res) {
  try {
    const resultado = await usuarioRepository.login({
      email: normalizarEmail(req.body?.email),
      senha: req.body?.senha,
    });
    await privacidadeService.registrarLog(
      req,
      resultado.usuario?.id,
      "login",
    );

    return res.status(200).json({
      ...resultado,
      usuario: normalizarUsuario(req, resultado.usuario),
    });
  } catch (error) {
    return res.status(401).json({
      sucesso: false,
      mensagem: "E-mail ou senha invÃ¡lidos.",
    });
  }
}

async function listarTodos(req, res) {
  try {
    const usuarios = await usuarioRepository.listarTodos();

    return res.json(usuarios.map((usuario) => normalizarUsuario(req, usuario)));
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao listar usuÃ¡rios.",
    });
  }
}

async function buscarPorId(req, res) {
  try {
    const usuario = await usuarioRepository.buscarPorId(req.params.id);

    if (!usuario) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "UsuÃ¡rio nÃ£o encontrado.",
      });
    }

    return res.json(normalizarUsuario(req, usuario));
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao buscar usuÃ¡rio.",
    });
  }
}

async function me(req, res) {
  try {
    const usuario = await usuarioRepository.buscarPorId(req.usuario.id);

    if (!usuario) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "UsuÃ¡rio nÃ£o encontrado.",
      });
    }

    return res.json(normalizarUsuario(req, usuario));
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao buscar perfil.",
    });
  }
}

async function atualizarMe(req, res) {
  try {
    const usuarioAtual = await usuarioRepository.buscarPorId(req.usuario.id);

    if (!usuarioAtual) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }

      return res.status(404).json({
        sucesso: false,
        mensagem: "UsuÃ¡rio nÃ£o encontrado.",
      });
    }

    const dados = dadosPerfilPermitidos(req.body, usuarioAtual);

    if (!dados.nome || !emailValido(dados.email) || dados.telefone.length < 10) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Dados invÃ¡lidos para atualizaÃ§Ã£o.",
      });
    }

    const resultado = await usuarioRepository.atualizarMeuPerfil(
      req.usuario.id,
      dados,
    );

    await privacidadeService.registrarLog(
      req,
      req.usuario.id,
      "alteracao_dados",
    );

    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao atualizar perfil.",
    });
  }
}

async function atualizarFotoPerfil(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Envie uma imagem para atualizar a foto de perfil.",
      });
    }

    if (!arquivoPareceImagem(req.file.path, req.file.mimetype)) {
      fs.unlinkSync(req.file.path);

      return res.status(400).json({
        sucesso: false,
        mensagem: "Arquivo de imagem invÃ¡lido.",
      });
    }

    const usuarioAtual = await usuarioRepository.buscarPorId(req.usuario.id);

    if (!usuarioAtual) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "UsuÃ¡rio nÃ£o encontrado.",
      });
    }

    const fotoUrl = `/uploads/perfis/${req.file.filename}`;
    const resultado = await usuarioRepository.atualizarFotoPerfil(
      req.usuario.id,
      fotoUrl,
    );
    const fotoUrlCompleta = normalizarUrlArquivo(req, fotoUrl);

    removerArquivoLocal(usuarioAtual.foto_url);
    await privacidadeService.registrarLog(
      req,
      req.usuario.id,
      "alteracao_dados",
    );

    return res.json({
      ...resultado,
      foto_url: fotoUrlCompleta,
      foto_perfil: fotoUrlCompleta,
    });
  } catch (error) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao atualizar foto de perfil.",
    });
  }
}

async function alterarSenha(req, res) {
  try {
    const { senha_atual, senhaAtual, nova_senha, novaSenha, confirmacao } =
      req.body;
    const senhaInformada = senha_atual || senhaAtual;
    const novaSenhaInformada = nova_senha || novaSenha;
    const confirmacaoInformada = confirmacao || req.body.confirmarNovaSenha;

    if (!senhaInformada || !novaSenhaInformada || !confirmacaoInformada) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Informe senha atual, nova senha e confirmaÃ§Ã£o.",
      });
    }

    if (novaSenhaInformada !== confirmacaoInformada) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "A confirmaÃ§Ã£o nÃ£o coincide com a nova senha.",
      });
    }

    if (!senhaForte(novaSenhaInformada)) {
      return res.status(400).json({
        sucesso: false,
        mensagem:
          "A nova senha deve ter pelo menos 8 caracteres, uma letra maiÃºscula, uma letra minÃºscula e um nÃºmero.",
      });
    }

    const usuario = await usuarioRepository.buscarComSenhaPorId(req.usuario.id);

    if (!usuario) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "UsuÃ¡rio nÃ£o encontrado.",
      });
    }

    if (!usuario.senha) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Nao foi possivel autenticar com essas credenciais.",
      });
    }

    const senhaCorreta = await bcrypt.compare(senhaInformada, usuario.senha);

    if (!senhaCorreta) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Senha atual incorreta.",
      });
    }

    const senhaCriptografada = await bcrypt.hash(
      novaSenhaInformada,
      obterBcryptRounds(),
    );
    const resultado = await usuarioRepository.alterarSenha(
      req.usuario.id,
      senhaCriptografada,
    );

    await privacidadeService.registrarLog(
      req,
      req.usuario.id,
      "alteracao_senha",
    );

    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao alterar senha.",
    });
  }
}

async function buscarConfiguracoes(req, res) {
  try {
    const configuracoes = await usuarioRepository.buscarConfiguracoes(
      req.usuario.id,
    );

    return res.json(configuracoes);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao buscar configuraÃ§Ãµes.",
    });
  }
}

async function salvarConfiguracoes(req, res) {
  try {
    const resultado = await usuarioRepository.salvarConfiguracoes(
      req.usuario.id,
      {
        notificacoes: Boolean(req.body.notificacoes),
        whatsapp: Boolean(req.body.whatsapp),
        email: Boolean(req.body.email),
        autenticacao_duas_etapas: Boolean(
          req.body.autenticacao_duas_etapas ?? req.body.autenticacaoDuasEtapas,
        ),
        marketing: Boolean(req.body.marketing),
      },
    );

    await privacidadeService.registrarLog(
      req,
      req.usuario.id,
      "alteracao_dados",
    );

    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao salvar configuraÃ§Ãµes.",
    });
  }
}

async function atualizar(req, res) {
  try {
    const dadosPerfil = dadosPerfilPermitidos(req.body);
    const perfil = String(req.body?.perfil || "").trim().toLowerCase();

    if (
      !dadosPerfil.nome ||
      !emailValido(dadosPerfil.email) ||
      dadosPerfil.telefone.length < 10 ||
      dadosPerfil.cpf.length !== 11 ||
      !perfilValidoParaAdmin(perfil)
    ) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Dados invÃ¡lidos para atualizaÃ§Ã£o.",
      });
    }

    const resultado = await usuarioRepository.atualizar(req.params.id, {
      ...dadosPerfil,
      perfil,
    });
    await privacidadeService.registrarLog(
      req,
      req.params.id,
      "alteracao_dados_admin",
    );

    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao atualizar usuÃ¡rio.",
    });
  }
}

async function excluir(req, res) {
  try {
    const resultado = await usuarioRepository.excluir(req.params.id);
    await privacidadeService.registrarLog(
      req,
      req.params.id,
      "exclusao_admin",
    );

    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao excluir usuÃ¡rio.",
    });
  }
}

module.exports = {
  cadastrar,
  login,
  listarTodos,
  buscarPorId,
  me,
  atualizarMe,
  atualizarFotoPerfil,
  alterarSenha,
  buscarConfiguracoes,
  salvarConfiguracoes,
  atualizar,
  excluir,
};

