const pagamentosService = require("../services/pagamentos.service");
const mercadoPagoService = require("../services/mercadoPago.service");

function mensagemPublica(error, fallback) {
  return error?.status && error.status < 500 ? error.message : fallback;
}

function sanitizarErroLog(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 4) return "[truncated]";

  if (Array.isArray(value)) {
    return value.map((item) => sanitizarErroLog(item, depth + 1));
  }

  if (typeof value === "string") {
    return value
      .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[cpf redacted]")
      .replace(/\b(?:APP_USR|TEST)-[A-Za-z0-9_-]+\b/g, "[mercado-pago-key redacted]")
      .replace(/\bBearer\s+[A-Za-z0-9._-]+\b/gi, "Bearer [redacted]")
      .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[jwt redacted]");
  }

  if (typeof value === "object") {
    return Object.entries(value).reduce((acc, [key, item]) => {
      const normalizedKey = key.toLowerCase();
      const sensitiveKey =
        normalizedKey.includes("token") ||
        normalizedKey.includes("authorization") ||
        normalizedKey.includes("password") ||
        normalizedKey.includes("senha") ||
        normalizedKey.includes("secret") ||
        normalizedKey.includes("jwt") ||
        normalizedKey.includes("public_key") ||
        normalizedKey.includes("publickey") ||
        normalizedKey.includes("access_token") ||
        normalizedKey.includes("card") ||
        normalizedKey.includes("cpf");

      acc[key] = sensitiveKey ? "[redacted]" : sanitizarErroLog(item, depth + 1);
      return acc;
    }, {});
  }

  return value;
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
        mensagem: error.message,
        codigo,
      },
    };
  }

  const body = {
    sucesso: false,
    mensagem: "Erro ao preparar pagamento.",
    codigo,
  };

  if (process.env.NODE_ENV !== "production") {
    body.detalhes = {
      etapa: error?.etapa,
      message: error?.message,
      status: error?.status,
    };
  }

  return {
    status: 500,
    body,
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
    console.log("Configuração segura Mercado Pago:", {
      accessTokenConfigurado: Boolean(process.env.MP_ACCESS_TOKEN?.trim()),
      ambiente: process.env.MP_ENVIRONMENT,
      frontendUrl: process.env.FRONTEND_URL,
      backendUrl: process.env.BACKEND_URL,
    });

    const resultado = await pagamentosService.criarPreferencia({
      contratoId: req.body?.contratoId ?? req.body?.contrato_id,
      imovelId: req.body?.imovelId ?? req.body?.imovel_id,
      usuario: req.usuario,
    });

    return res.status(201).json(resultado);
  } catch (error) {
    console.error("Erro ao criar preferência:", {
      message: error?.message,
      status: error?.status,
      codigo: error?.codigo,
      etapa: error?.etapa,
      cause: sanitizarErroLog(error?.cause),
      apiResponse: sanitizarErroLog(error?.response?.data),
      stack: error?.stack,
    });

    return res.status(error?.status || 500).json({
      sucesso: false,
      mensagem: error?.message || "Erro ao preparar pagamento.",
      codigo: error?.codigo || "ERRO_CRIAR_PREFERENCIA",
      etapa: error?.etapa || null,
      detalhes:
        process.env.NODE_ENV === "production"
          ? null
          : sanitizarErroLog(error?.response?.data || error?.cause || null),
    });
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

async function diagnosticarMercadoPagoSdk(req, res) {
  if (process.env.NODE_ENV === "production") {
    return res.status(404).json({
      sucesso: false,
      mensagem: "Rota disponivel apenas em desenvolvimento.",
    });
  }

  return res.json(mercadoPagoService.diagnosticarSdk());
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

async function resumoFinanceiroUsuario(req, res) {
  try {
    const resumo = await pagamentosService.resumoFinanceiroUsuario(req.usuario);

    return res.json({
      sucesso: true,
      resumo,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao carregar financeiro do usuario."),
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

    console.error("[MercadoPago Webhook] erro interno ao processar notificacao.");
    return res.sendStatus(500);
  }
}

module.exports = {
  buscarPorId,
  confirmarRetornoMercadoPago,
  diagnosticarMercadoPagoSdk,
  consultarStatusAluguelImovel,
  consultarStatusMercadoPago,
  consultarStatusPorId,
  criarPreferenciaMercadoPago,
  listarMeus,
  listarPorContrato,
  listarTodos,
  resumoFinanceiroLocatario,
  resumoFinanceiroUsuario,
  webhookMercadoPago,
};
