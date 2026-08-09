const imovelRepository = require("../repositories/imoveis.repository");
const proprietarioRepository = require("../repositories/proprietarios.repository");
const { normalizarTexto } = require("../utils/security");
const { publicErrorMessage } = require("../utils/publicErrors");

function mensagemPublica(error, fallback) {
  return publicErrorMessage(error, fallback);
}

function getBaseUrl(req) {
  return `${req.protocol}://${req.get("host")}`;
}

function normalizarImagemPrincipalUrl(req, imovel) {
  if (!imovel?.imagem_principal_url) return imovel;

  const url = String(imovel.imagem_principal_url).replace(/\\/g, "/");

  if (/^https?:\/\//i.test(url)) {
    return {
      ...imovel,
      imagem_principal_url: url,
    };
  }

  return {
    ...imovel,
    imagem_principal_url: `${getBaseUrl(req)}${url.startsWith("/") ?"" : "/"}${url}`,
  };
}

function normalizarListaImoveis(req, imoveis) {
  return imoveis.map((imovel) => normalizarImagemPrincipalUrl(req, imovel));
}

function numeroOuZero(valor) {
  const numero = Number(valor);
  return Number.isFinite(numero) ?numero : 0;
}

function booleano(valor) {
  return valor === true || valor === "true" || valor === "1" || valor === 1 ?1 : 0;
}

function criarErroValidacao(mensagem, status = 400) {
  const error = new Error(mensagem);
  error.status = status;
  error.expose = true;
  return error;
}

function normalizarId(valor) {
  const id = Number.parseInt(valor, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function proprietarioEstaAtivo(proprietario) {
  return String(proprietario?.status || "").trim().toLowerCase() === "ativo";
}

function montarDadosImovel(body) {
  const status = normalizarTexto(body?.status, 40);

  return {
    titulo: normalizarTexto(body?.titulo, 160),
    descricao: normalizarTexto(body?.descricao, 5000),
    finalidade: normalizarTexto(body?.finalidade, 40),
    tipo: normalizarTexto(body?.tipo, 60),
    valor: numeroOuZero(body?.valor),
    condominio: numeroOuZero(body?.condominio),
    iptu: numeroOuZero(body?.iptu),
    area: numeroOuZero(body?.area),
    quartos: numeroOuZero(body?.quartos),
    banheiros: numeroOuZero(body?.banheiros),
    vagas: numeroOuZero(body?.vagas),
    mobiliado: booleano(body?.mobiliado),
    aceita_pet: booleano(body?.aceita_pet),
    endereco: normalizarTexto(body?.endereco, 180),
    numero: normalizarTexto(body?.numero, 30),
    complemento: normalizarTexto(body?.complemento, 120),
    bairro: normalizarTexto(body?.bairro, 120),
    cidade: normalizarTexto(body?.cidade, 120),
    estado: normalizarTexto(body?.estado, 2).toUpperCase(),
    cep: String(body?.cep || "").replace(/\D/g, "").slice(0, 8),
    status: status || "Disponível",
  };
}

async function atribuirProprietarioCadastro(dados, usuario, body) {
  if (usuario?.perfil === "admin") {
    const proprietarioId = normalizarId(body?.proprietario_id);

    if (!proprietarioId) {
      throw criarErroValidacao("Selecione um proprietario valido para o imovel.");
    }

    const proprietario = await proprietarioRepository.buscarPorId(proprietarioId);

    if (!proprietario) {
      throw criarErroValidacao("Proprietario nao encontrado.", 404);
    }

    if (!proprietarioEstaAtivo(proprietario)) {
      throw criarErroValidacao("O proprietario selecionado nao esta ativo.", 422);
    }

    dados.proprietario_id = proprietario.id;
    return;
  }

  const proprietario = await proprietarioRepository.buscarPorUsuarioId(
    usuario.id,
  );

  if (!proprietario) {
    throw criarErroValidacao("Apenas proprietarios podem cadastrar imoveis.", 403);
  }

  dados.proprietario_id = proprietario.id;
}

// Cadastrar imóvel
async function cadastrar(req, res) {
  try {
    if (!req.body) {
      return res.status(400).json({
        sucesso: false,
        mensagem: "Body não enviado",
      });
    }

    const dados = montarDadosImovel(req.body);

    await atribuirProprietarioCadastro(dados, req.usuario, req.body);

    const resultado = await imovelRepository.cadastrar(dados);

    return res.status(201).json(resultado);
  } catch (error) {
    const status = Number(error.status || 500);

    if ([400, 403, 404, 422].includes(status)) {
      return res.status(status).json({
        sucesso: false,
        mensagem: error.message,
      });
    }

    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao cadastrar imóvel.",
    });
  }
}

// Listar imóveis
async function listar(req, res) {
  try {
    const imoveis = await imovelRepository.listar(req.query);
    return res.json(normalizarListaImoveis(req, imoveis));
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao listar imóveis.",
    });
  }
}

// Listar imoveis disponiveis para o catalogo publico
async function listarDisponiveis(req, res) {
  try {
    const imoveis = await imovelRepository.listarDisponiveis();
    return res.json(normalizarListaImoveis(req, imoveis));
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao listar imóveis disponíveis.",
    });
  }
}

// Buscar por ID
async function buscarPorId(req, res) {
  try {
    const imovel = await imovelRepository.buscarPorId(req.params.id);

    if (!imovel) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Imóvel não encontrado.",
      });
    }

    return res.json(imovel);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao buscar imóvel.",
    });
  }
}

// Atualizar imóvel
async function atualizar(req, res) {
  try {
    const dados = montarDadosImovel(req.body);

    const imovelExistente = await imovelRepository.buscarPorId(req.params.id);

    if (!imovelExistente) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Imóvel não encontrado.",
      });
    }

    // ADMIN
    if (req.usuario.perfil === "admin") {
      dados.proprietario_id = imovelExistente.proprietario_id;

      const resultado = await imovelRepository.atualizar(req.params.id, dados);
      return res.json(resultado);
    }

    // PROPRIETÁRIO
    const proprietario = await proprietarioRepository.buscarPorUsuarioId(
      req.usuario.id,
    );

    if (!proprietario) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Apenas proprietários podem atualizar imóveis.",
      });
    }

    if (imovelExistente.proprietario_id !== proprietario.id) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Você não tem permissão para alterar este imóvel.",
      });
    }

    dados.proprietario_id = proprietario.id;

    const resultado = await imovelRepository.atualizar(req.params.id, dados);
    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao atualizar imóvel."),
    });
  }
}

// Excluir imóvel
async function excluir(req, res) {
  try {
    const imovelExistente = await imovelRepository.buscarPorId(req.params.id);

    if (!imovelExistente) {
      return res.status(404).json({
        sucesso: false,
        mensagem: "Imóvel não encontrado.",
      });
    }

    // ADMIN
    if (req.usuario.perfil === "admin") {
      const resultado = await imovelRepository.excluir(
        req.params.id,
        imovelExistente.proprietario_id,
      );

      return res.json(resultado);
    }

    // PROPRIETÁRIO
    const proprietario = await proprietarioRepository.buscarPorUsuarioId(
      req.usuario.id,
    );

    if (!proprietario) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Apenas proprietários podem excluir imóveis.",
      });
    }

    if (imovelExistente.proprietario_id !== proprietario.id) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Você não tem permissão para excluir este imóvel.",
      });
    }

    const resultado = await imovelRepository.excluir(
      req.params.id,
      proprietario.id,
    );

    return res.json(resultado);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao excluir imóvel."),
    });
  }
}

// Meus imóveis
async function meusImoveis(req, res) {
  try {
    const proprietario = await proprietarioRepository.buscarPorUsuarioId(
      req.usuario.id,
    );

    if (!proprietario) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Apenas proprietários podem acessar seus imóveis.",
      });
    }

    const imoveis = await imovelRepository.meusImoveis(proprietario.id);

    return res.json(imoveis);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao listar seus imóveis."),
    });
  }
}

module.exports = {
  cadastrar,
  listar,
  listarDisponiveis,
  buscarPorId,
  atualizar,
  excluir,
  meusImoveis,
};
