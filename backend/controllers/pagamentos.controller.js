const pagamentosService = require("../services/pagamentos.service");
const mercadoPagoService = require("../services/mercadoPago.service");

function mensagemPublica(error, fallback) {
  return error?.status && error.status < 500 ? error.message : fallback;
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
      contratoId: req.body?.contrato_id,
      imovelId: req.body?.imovel_id,
      usuario: req.usuario,
    });

    return res.status(201).json(resultado);
  } catch (error) {
    return res.status(error.status || 500).json({
      sucesso: false,
      mensagem: mensagemPublica(error, "Erro ao preparar pagamento."),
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
