const pagamentosService = require("../services/pagamentos.service");
const logger = require("../utils/logger");
const { publicErrorMessage } = require("../utils/publicErrors");

function mensagemPublica(error, fallback) {
  return publicErrorMessage(error, fallback);
}

function isErroMysql(error) {
  return Boolean(
    error?.sql ||
      error?.sqlState ||
      error?.sqlMessage ||
      String(error?.code || "").startsWith("ER_") ||
      error?.codigo === "ERRO_BANCO_PAGAMENTO",
  );
}

function isErroConfiguracaoMercadoPago(error) {
  if (error?.codigo !== "ERRO_CONFIGURACAO_MERCADO_PAGO") return false;

  const message = String(error?.message || "");
  return (
    message.includes("MP_ACCESS_TOKEN") ||
    message.includes("FRONTEND_URL") ||
    message.includes("BACKEND_URL")
  );
}

function classificarErroCriarPreferencia(error) {
  if (isErroMysql(error)) return "ERRO_BANCO_PAGAMENTO";
  if (isErroConfiguracaoMercadoPago(error)) {
    return "ERRO_CONFIGURACAO_MERCADO_PAGO";
  }
  if (error?.expose && error?.status && error.status < 500) {
    return error.codigo || "ERRO_VALIDACAO_PAGAMENTO";
  }

  return error?.codigo || "ERRO_CRIAR_PREFERENCIA";
}

function respostaErroCriarPreferencia(error) {
  const isPublicError = Boolean(error?.expose && error?.status && error.status < 500);
  const codigo = classificarErroCriarPreferencia(error);

  if (isPublicError) {
    return {
      status: error.status,
      body: {
        sucesso: false,
        mensagem: publicErrorMessage(error, "Nao foi possivel preparar o pagamento."),
      },
    };
  }

  return {
    status: codigo === "ERRO_CONFIGURACAO_MERCADO_PAGO" ? 503 : 500,
    body: {
      sucesso: false,
      mensagem: "Nao foi possivel preparar o pagamento. Tente novamente.",
    },
  };
}

async function listarTodos(req, res) {
  try {
    const pagamentos = await pagamentosService.listarTodos();

    return res.json(pagamentos);
  } catch (error) {
    return res.status(500).json({
      sucesso: false,
      mensagem: "Erro ao listar pagamentos.",
    });
  }
}

async function criarPreferenciaMercadoPago(req, res) {
  try {
    const resultado = await pagamentosService.criarPreferencia({
      contratoId: req.body?.contratoId ?? req.body?.contrato_id,
      imovelId: req.body?.imovelId ?? req.body?.imovel_id,
      usuario: req.usuario,
    });

    return res.status(201).json(resultado);
  } catch (error) {
    logger.error("Erro ao criar preferencia Mercado Pago.", {
      error,
      status: error?.status,
      codigo: error?.codigo,
      etapa: error?.etapa,
      cause: error?.cause,
      apiResponse: error?.response?.data,
    });
    const resposta = respostaErroCriarPreferencia(error);

    return res.status(resposta.status).json(resposta.body);
  }
}

async function criarPreferenciaMensalidadeMercadoPago(req, res) {
  try {
    const resultado = await pagamentosService.criarPreferenciaPorMensalidade({
      pagamentoId: req.params.pagamentoId,
      usuario: req.usuario,
    });

    return res.status(201).json(resultado);
  } catch (error) {
    logger.error("Erro ao criar preferencia de mensalidade Mercado Pago.", {
      error,
      status: error?.status,
      codigo: error?.codigo,
      etapa: error?.etapa,
      cause: error?.cause,
      apiResponse: error?.response?.data,
    });
    const resposta = respostaErroCriarPreferencia(error);

    return res.status(resposta.status).json(resposta.body);
  }
}

async function consultarStatusMercadoPago(req, res) {
  try {
    const resultado = await pagamentosService.consultarStatus({
      pagamentoId: req.query.pagamento_id,
      externalReference: req.query.external_reference,
      mpPaymentId: req.query.payment_id || req.query.collection_id,
      usuario: req.usuario,
    });

    return res.json(resultado);
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao consultar pagamento."),
    });
  }
}

async function confirmarRetornoMercadoPago(req, res) {
  try {
    const resultado = await pagamentosService.confirmarRetornoMercadoPago(
      req.query,
      req.usuario,
    );

    return res.json(resultado);
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao confirmar pagamento."),
    });
  }
}

async function consultarStatusAluguelImovel(req, res) {
  try {
    const resultado = await pagamentosService.consultarStatusAluguelImovel(
      req.params.imovelId,
      req.usuario,
    );

    return res.json(resultado);
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao consultar aluguel do imovel."),
    });
  }
}

async function buscarPorId(req, res) {
  try {
    const pagamento = await pagamentosService.buscarDetalhe(
      req.params.id,
      req.usuario,
    );

    return res.json({
      sucesso: true,
      pagamento,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao buscar pagamento."),
    });
  }
}

async function consultarStatusPorId(req, res) {
  try {
    const resultado = await pagamentosService.consultarStatusPorId(
      req.params.id,
      req.usuario,
    );

    return res.json(resultado);
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao consultar pagamento."),
    });
  }
}

async function listarMeus(req, res) {
  try {
    const pagamentos = await pagamentosService.listarMeus(req.usuario);

    return res.json({
      sucesso: true,
      pagamentos,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao listar pagamentos."),
    });
  }
}

async function listarMensalidades(req, res) {
  try {
    const mensalidades = await pagamentosService.listarMensalidades(
      req.usuario,
    );

    return res.json({
      sucesso: true,
      mensalidades,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao listar mensalidades."),
    });
  }
}

async function listarPorContrato(req, res) {
  try {
    const pagamentos = await pagamentosService.listarPorContrato(
      req.params.contratoId,
      req.usuario,
    );

    return res.json({
      sucesso: true,
      pagamentos,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao listar pagamentos do contrato."),
    });
  }
}

async function resumoFinanceiroLocatario(req, res) {
  try {
    const resumo = await pagamentosService.resumoFinanceiroLocatario(req.usuario);

    return res.json({
      sucesso: true,
      resumo,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao carregar financeiro do locatario."),
    });
  }
}

async function webhookMercadoPago(req, res) {
  try {
    await pagamentosService.processarWebhook(req);

    return res.sendStatus(200);
  } catch (error) {
    if (error.status === 401) {
      return res.sendStatus(401);
    }

    logger.error("Falha ao processar webhook Mercado Pago.", error);
    return res.sendStatus(500);
  }
}

module.exports = {
  buscarPorId,
  confirmarRetornoMercadoPago,
  consultarStatusAluguelImovel,
  consultarStatusMercadoPago,
  consultarStatusPorId,
  criarPreferenciaMensalidadeMercadoPago,
  criarPreferenciaMercadoPago,
  listarMensalidades,
  listarMeus,
  listarPorContrato,
  listarTodos,
  resumoFinanceiroLocatario,
  webhookMercadoPago,
};

