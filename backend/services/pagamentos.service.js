const crypto = require("crypto");

const mercadoPagoService = require("./mercadoPago.service");
const pagamentosRepository = require("../repositories/pagamentos.repository");
const logger = require("../utils/logger");

function criarErro(mensagem, status = 400) {
  const error = new Error(mensagem);
  error.status = status;
  error.expose = status < 500;
  error.codigo = status < 500 ? "ERRO_VALIDACAO_PAGAMENTO" : "ERRO_INTERNO_PAGAMENTO";
  return error;
}

function arredondarMoeda(valor) {
  return Math.round(Number(valor || 0) * 100) / 100;
}

function marcarErroInterno(error, etapa, codigo) {
  if (!error.etapa) error.etapa = etapa;
  if (!error.codigo || !error.expose) error.codigo = codigo;
  return error;
}

function isErroMysql(error) {
  return Boolean(
    error?.sql ||
      error?.sqlState ||
      error?.sqlMessage ||
      String(error?.code || "").startsWith("ER_"),
  );
}

function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

function validarEmailPagador(contrato) {
  const email = String(contrato?.locatario_email || "").trim();

  if (email && !emailValido(email)) {
    throw criarErro("Email do pagador invalido.", 400);
  }

  return email;
}

function selecionarInitPoint({ checkout_url, sandbox_checkout_url }) {
  const ambiente = mercadoPagoService.getMercadoPagoEnvironment();

  if (ambiente === "test" || ambiente === "sandbox") {
    return sandbox_checkout_url || checkout_url || null;
  }

  return checkout_url || sandbox_checkout_url || null;
}

function calcularValoresPagamento(contrato) {
  const totalCentavos = Math.round(Number(contrato.valor_aluguel || 0) * 100);

  if (!Number.isFinite(totalCentavos) || totalCentavos <= 0) {
    throw criarErro("Contrato sem valor válido para pagamento.", 409);
  }

  const cobraComissao = !Number(contrato.comissao_primeiro_pagamento_cobrada);
  const comissaoCentavos = cobraComissao ? Math.round(totalCentavos * 0.5) : 0;
  const proprietarioCentavos = totalCentavos - comissaoCentavos;

  return {
    valor_total: arredondarMoeda(totalCentavos / 100),
    valor_comissao: arredondarMoeda(comissaoCentavos / 100),
    valor_proprietario: arredondarMoeda(proprietarioCentavos / 100),
    percentual_comissao: cobraComissao ? 50 : 0,
    tipo_pagamento: cobraComissao
      ? "primeiro_pagamento_comissao"
      : "pagamento_aluguel",
  };
}

function formatDateOnly(value) {
  if (!value) return null;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return date.toISOString().slice(0, 10);
}

function getReferenciaMes(contrato) {
  const base = new Date(contrato.data_inicio || Date.now());

  if (Number.isNaN(base.getTime())) {
    return new Date().toISOString().slice(0, 7);
  }

  return base.toISOString().slice(0, 7);
}

function normalizarStatusContrato(status) {
  return String(status || "").trim().toLowerCase();
}

function normalizarStatus(status) {
  return String(status || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function normalizarPerfil(perfil) {
  return String(perfil || "").trim().toLowerCase();
}

function isAdmin(usuario) {
  return normalizarPerfil(usuario?.perfil) === "admin";
}

function isProprietario(usuario) {
  return normalizarPerfil(usuario?.perfil) === "proprietario";
}

function traduzirStatusPagamento(status) {
  const mapa = {
    approved: "Pago",
    pending: "Pendente",
    in_process: "Em analise",
    rejected: "Rejeitado",
    cancelled: "Cancelado",
    canceled: "Cancelado",
    refunded: "Reembolsado",
    charged_back: "Contestacao",
  };

  return mapa[String(status || "").toLowerCase()] || "Nao confirmado";
}

function arredondarCentavos(value) {
  return Math.round(Number(value || 0) * 100);
}

function validarPagamentoOficialContraInterno(payment, pagamento) {
  if (!payment || !pagamento) return;

  if (
    pagamento.external_reference &&
    payment.external_reference &&
    payment.external_reference !== pagamento.external_reference
  ) {
    throw criarErro("Pagamento nao corresponde a cobranca solicitada.", 403);
  }

  if (
    payment.transaction_amount !== undefined &&
    arredondarCentavos(payment.transaction_amount) !==
      arredondarCentavos(pagamento.valor_total || pagamento.valor)
  ) {
    throw criarErro("Valor do pagamento nao corresponde a cobranca.", 403);
  }

  if (payment.currency_id && String(payment.currency_id).toUpperCase() !== "BRL") {
    throw criarErro("Moeda do pagamento nao corresponde a cobranca.", 403);
  }
}

function podeAcessarPagamento(pagamento, usuario) {
  if (!pagamento || !usuario) return false;
  if (isAdmin(usuario)) return true;

  const usuarioId = Number(usuario.id);

  return (
    Number(pagamento.usuario_id) === usuarioId ||
    Number(pagamento.locatario_usuario_id) === usuarioId ||
    Number(pagamento.proprietario_usuario_id) === usuarioId
  );
}

function garantirAcessoPagamento(pagamento, usuario) {
  if (!pagamento) {
    throw criarErro("Pagamento nao encontrado.", 404);
  }

  if (!podeAcessarPagamento(pagamento, usuario)) {
    throw criarErro("Voce nao tem permissao para acessar este pagamento.", 403);
  }
}

function garantirAcessoContratoFinanceiro(contrato, usuario) {
  if (!contrato) {
    throw criarErro("Contrato nao encontrado.", 404);
  }

  if (isAdmin(usuario)) return;

  const usuarioId = Number(usuario?.id);
  const contratoDoLocatario = Number(contrato.locatario_usuario_id) === usuarioId;
  const contratoDoProprietario =
    Number(contrato.proprietario_usuario_id) === usuarioId;

  if (!contratoDoLocatario && !contratoDoProprietario) {
    throw criarErro("Voce nao tem permissao para acessar este contrato.", 403);
  }
}

function garantirContratoPagavel(contrato, usuario) {
  if (!contrato) {
    throw criarErro("Contrato não encontrado.", 404);
  }

  const statusContrato = normalizarStatusContrato(contrato.status);
  if (!["ativo", "aguardando_pagamento"].includes(statusContrato)) {
    throw criarErro("Este contrato não está disponível para pagamento.", 409);
  }

  if (Number(contrato.locatario_usuario_id) !== Number(usuario.id)) {
    throw criarErro("Você não tem permissão para pagar este contrato.", 403);
  }
}

function montarBackUrl(path, pagamento) {
  const url = new URL(`${mercadoPagoService.getPublicFrontendUrl()}${path}`);

  url.searchParams.set("pagamento_id", String(pagamento.id));
  url.searchParams.set("external_reference", pagamento.external_reference);

  return url.toString();
}

function montarPreferencia({ contrato, pagamento }) {
  const backendUrl = mercadoPagoService.getPublicBackendUrl();
  const valor = Number(pagamento.valor_total);
  const quantidade = 1;
  const imovelId = contrato.imovel_id || contrato.id_imovel || contrato.id;
  const tituloImovel = String(contrato.imovel || "").trim();
  const title = `Locacao - ${tituloImovel || `Imovel ${imovelId}`}`.trim();
  const emailPagador = validarEmailPagador(contrato);
  const isPrimeiroPagamento = pagamento.percentual_comissao > 0;

  if (!Number.isFinite(valor) || valor <= 0) {
    throw criarErro("Valor do pagamento invalido.", 400);
  }

  if (!Number.isInteger(quantidade) || quantidade <= 0) {
    throw criarErro("Quantidade do item de pagamento invalida.", 400);
  }

  if (!title) {
    throw criarErro("Titulo do pagamento invalido.", 400);
  }

  return {
    items: [
      {
        id: String(imovelId),
        title,
        description: isPrimeiroPagamento
          ? `Primeiro pagamento referente ao imovel ${imovelId}`
          : `Pagamento do aluguel referente ao imovel ${imovelId}`,
        quantity: quantidade,
        currency_id: "BRL",
        unit_price: valor,
      },
    ],
    payer: emailPagador
      ? {
          email: emailPagador,
          name: contrato.locatario_nome || undefined,
        }
      : undefined,
    back_urls: {
      success: montarBackUrl("/pages/pagamento/sucesso/index.html", pagamento),
      failure: montarBackUrl("/pages/pagamento/erro/index.html", pagamento),
      pending: montarBackUrl("/pages/pagamento/pendente/index.html", pagamento),
    },
    payment_methods: {
      excluded_payment_types: [
        { id: "credit_card" },
        { id: "debit_card" },
        { id: "prepaid_card" },
        { id: "ticket" },
      ],
      installments: 1,
    },
    auto_return: "approved",
    notification_url: `${backendUrl}/api/pagamentos/mercado-pago/webhook`,
    external_reference: pagamento.external_reference,
    metadata: {
      pagamento_id: pagamento.id,
      contrato_id: contrato.id,
      proprietario_id: contrato.id_proprietario,
      locatario_id: contrato.id_locatario,
      tipo_pagamento: pagamento.tipo_pagamento,
    },
    statement_descriptor: "PORTA CERTA",
  };
}

function respostaPreferencia(pagamento) {
  const initPoint = selecionarInitPoint({
    checkout_url: pagamento.checkout_url,
    sandbox_checkout_url: pagamento.sandbox_checkout_url,
  });

  return {
    sucesso: true,
    pagamento_id: pagamento.id,
    contrato_id: pagamento.contrato_id,
    preference_id: pagamento.mercado_pago_preference_id,
    preferenceId: pagamento.mercado_pago_preference_id,
    initPoint,
    checkout_url: pagamento.checkout_url,
    sandbox_checkout_url: pagamento.sandbox_checkout_url,
  };
}

async function criarPreferencia({ contratoId, imovelId, usuario }) {
  const perfil = String(usuario?.perfil || "").toLowerCase();

  if (!["usuario", "locatario"].includes(perfil)) {
    throw criarErro("Perfil não autorizado para criar pagamentos.", 403);
  }

  const contratoIdNumber = contratoId ? Number(contratoId) : null;
  const imovelIdNumber = imovelId ? Number(imovelId) : null;
  if (
    contratoIdNumber !== null &&
    (!Number.isInteger(contratoIdNumber) || contratoIdNumber <= 0)
  ) {
    throw criarErro("Contrato inválido.", 400);
  }

  if (contratoIdNumber && imovelIdNumber) {
    throw criarErro("Informe contrato_id ou imovel_id, nao ambos.", 400);
  }

  if (
    imovelIdNumber !== null &&
    (!Number.isInteger(imovelIdNumber) || imovelIdNumber <= 0)
  ) {
    throw criarErro("Imovel invalido.", 400);
  }

  if (!contratoIdNumber && !imovelIdNumber) {
    throw criarErro("Informe um contrato ou imovel para pagamento.", 400);
  }

  try {
    mercadoPagoService.validarConfiguracaoCheckout();
  } catch (error) {
    throw marcarErroInterno(
      error,
      "configuracao_mercado_pago",
      "ERRO_CONFIGURACAO_MERCADO_PAGO",
    );
  }

  let resultado;

  try {
    resultado = await pagamentosRepository.withPaymentTransaction(
      async (connection) => {
      const contrato = imovelIdNumber
        ? await pagamentosRepository.prepararContratoPorImovelParaPagamentoComLock(
            connection,
            imovelIdNumber,
            usuario,
          )
        : await pagamentosRepository.buscarContratoParaPagamentoComLock(
            connection,
            contratoIdNumber,
          );

      garantirContratoPagavel(contrato, usuario);
      validarEmailPagador(contrato);

      const pagamentoAberto = await pagamentosRepository.buscarPagamentoAberto(
        connection,
        contrato.id,
        usuario.id,
      );

      if (pagamentoAberto) {
        if (!pagamentoAberto.mercado_pago_preference_id) {
          throw criarErro("Pagamento em preparação. Tente novamente em alguns segundos.", 409);
        }

        return {
          contrato,
          pagamento: pagamentoAberto,
          existente: true,
        };
      }

      const valores = calcularValoresPagamento(contrato);
      const pagamentoId = await pagamentosRepository.criarPagamento(connection, {
        contrato_id: contrato.id,
        usuario_id: usuario.id,
        locatario_id: contrato.id_locatario,
        proprietario_id: contrato.id_proprietario,
        imovel_id: contrato.imovel_id || contrato.id_imovel,
        tipo: "aluguel",
        metodo: null,
        status: "pending",
        ambiente: mercadoPagoService.getMercadoPagoEnvironment(),
        external_reference: `pc_${crypto.randomUUID()}`,
        idempotency_key: crypto.randomUUID(),
        referencia_mes: getReferenciaMes(contrato),
        numero_parcela: 1,
        vencimento: formatDateOnly(contrato.data_inicio),
        ...valores,
      });

      return {
        contrato,
        pagamento: await pagamentosRepository.buscarPorId(
          pagamentoId,
          connection,
        ),
        existente: false,
      };
      },
    );
  } catch (error) {
    if (!error.expose || isErroMysql(error)) {
      marcarErroInterno(error, "banco_pagamento", "ERRO_BANCO_PAGAMENTO");
    }
    throw error;
  }

  if (resultado.existente) {
    return respostaPreferencia(resultado.pagamento);
  }

  let preferenceBody;
  let preference;

  try {
    preferenceBody = montarPreferencia(resultado);
    preference = await mercadoPagoService.criarPreferencia(
      preferenceBody,
      resultado.pagamento.idempotency_key,
    );
  } catch (error) {
    throw marcarErroInterno(
      error,
      error.etapa || "mercado_pago_preferencia",
      error.codigo || "ERRO_CRIAR_PREFERENCIA",
    );
  }

  try {
    await pagamentosRepository.atualizarPreferencia(
      resultado.pagamento.id,
      preference,
    );
  } catch (error) {
    throw marcarErroInterno(
      error,
      "banco_atualizar_preferencia",
      "ERRO_BANCO_PAGAMENTO",
    );
  }

  let pagamentoAtualizado;

  try {
    pagamentoAtualizado = await pagamentosRepository.buscarPorId(
      resultado.pagamento.id,
    );
  } catch (error) {
    throw marcarErroInterno(error, "banco_pagamento", "ERRO_BANCO_PAGAMENTO");
  }

  return respostaPreferencia(pagamentoAtualizado);
}

function obterMercadoPagoPaymentId(req) {
  const resource = String(req.query.resource || req.body?.resource || "");
  const resourceMatch = resource.match(/\/payments\/(\d+)/i);

  return (
    req.query.payment_id ||
    req.query.collection_id ||
    req.query["data.id"] ||
    req.query.data_id ||
    req.query.id ||
    req.body?.data?.id ||
    req.body?.id ||
    (resourceMatch ? resourceMatch[1] : null)
  );
}

function getWebhookTopic(req) {
  return String(
    req.query.topic ||
      req.query.type ||
      req.body?.type ||
      req.body?.topic ||
      "",
  ).toLowerCase();
}

function getWebhookAction(req) {
  return String(req.body?.action || req.query.action || "").toLowerCase();
}

function logWebhookSeguro({ paymentId, status, externalReference, action }) {
  logger.info("Webhook Mercado Pago processado.", {
    paymentId: paymentId || "-",
    status: status || "-",
    externalReference: externalReference || "-",
    action: action || "-",
  });
}

function mapearEstadoAluguel(row, usuario) {
  const pagamentoStatus = normalizarStatus(row?.pagamento_status);
  const contratoStatus = normalizarStatus(row?.contrato_status);
  const imovelStatus = normalizarStatus(row?.status);

  if (Number(row?.proprietario_usuario_id) === Number(usuario?.id)) {
    return "proprio";
  }

  if (row?.possui_contrato_ativo_outro_usuario) {
    return "alugado";
  }

  if (pagamentoStatus === "approved" || contratoStatus === "ativo") {
    return "aprovado";
  }

  if (pagamentoStatus === "pending") {
    return "pendente";
  }

  if (pagamentoStatus === "in process" || pagamentoStatus === "in_process") {
    return "analise";
  }

  if (pagamentoStatus === "rejected") {
    return "rejeitado";
  }

  if (pagamentoStatus === "cancelled" || pagamentoStatus === "canceled") {
    return "cancelado";
  }

  if (imovelStatus !== "disponivel") {
    return "indisponivel";
  }

  return "disponivel";
}

async function consultarStatusAluguelImovel(imovelId, usuario) {
  const imovelIdNumber = Number(imovelId);

  if (!Number.isInteger(imovelIdNumber) || imovelIdNumber <= 0) {
    throw criarErro("Imovel invalido.", 400);
  }

  const row = await pagamentosRepository.buscarStatusAluguelImovelParaUsuario(
    imovelIdNumber,
    usuario.id,
  );

  if (!row) {
    throw criarErro("Imovel nao encontrado.", 404);
  }

  return {
    sucesso: true,
    imovel_id: imovelIdNumber,
    estado: mapearEstadoAluguel(row, usuario),
    contrato_id: row.contrato_id || null,
    contrato_status: row.contrato_status || null,
    pagamento_id: row.pagamento_id || null,
    pagamento_status: row.pagamento_status || null,
    valor_total: row.valor_total || row.valor || null,
    valor_comissao: row.valor_comissao || null,
    valor_proprietario: row.valor_proprietario || null,
    initPoint: selecionarInitPoint({
      checkout_url: row.checkout_url,
      sandbox_checkout_url: row.sandbox_checkout_url,
    }),
    checkout_url: row.checkout_url || null,
    sandbox_checkout_url: row.sandbox_checkout_url || null,
  };
}

async function sincronizarPagamentoOficial(paymentId, pagamentoEsperado = null) {
  const pagamentoMercadoPago = await mercadoPagoService.consultarPagamento(
    paymentId,
  );

  validarPagamentoOficialContraInterno(pagamentoMercadoPago, pagamentoEsperado);

  if (
    pagamentoEsperado?.external_reference &&
    pagamentoMercadoPago?.external_reference &&
    pagamentoMercadoPago.external_reference !== pagamentoEsperado.external_reference
  ) {
    throw criarErro("Pagamento não corresponde à cobrança solicitada.", 403);
  }

  return pagamentosRepository.processarPagamentoOficial(pagamentoMercadoPago);
}

function montarRespostaConfirmacao(pagamento) {
  return {
    sucesso: true,
    status: pagamento.status || "pending",
    status_traduzido: traduzirStatusPagamento(pagamento.status),
    status_detail: pagamento.status_detail || null,
    pagamento_id: pagamento.id,
    mercado_pago_payment_id: pagamento.mercado_pago_payment_id || null,
    preference_id: pagamento.mercado_pago_preference_id || null,
    contrato_id: pagamento.contrato_id || null,
    contrato_codigo: pagamento.contrato_codigo || null,
    imovel_id: pagamento.imovel_id || null,
    imovel: pagamento.imovel || null,
    valor: pagamento.valor_total ?? pagamento.valor ?? null,
    pago_em: pagamento.pago_em || null,
    criado_em: pagamento.criado_em || null,
    preferenceId: pagamento.mercado_pago_preference_id || null,
    initPoint: selecionarInitPoint({
      checkout_url: pagamento.checkout_url,
      sandbox_checkout_url: pagamento.sandbox_checkout_url,
    }),
    checkout_url: pagamento.checkout_url || null,
    sandbox_checkout_url: pagamento.sandbox_checkout_url || null,
  };
}

async function confirmarRetornoMercadoPago(query, usuario) {
  const paymentId = query.payment_id || query.collection_id || null;
  const pagamentoId = query.pagamento_id || null;
  const externalReference = query.external_reference || null;
  const preferenceId = query.preference_id || null;

  if (!paymentId && !pagamentoId && !externalReference && !preferenceId) {
    throw criarErro("Informe um identificador do pagamento.", 400);
  }

  let pagamentoLocal = await pagamentosRepository.obterPagamentoRetorno({
    pagamentoId,
    externalReference,
    preferenceId,
    usuarioId: usuario.id,
    perfil: usuario.perfil,
  });

  if (paymentId) {
    const pagamentoMercadoPago = await mercadoPagoService.consultarPagamento(paymentId);

    if (
      externalReference &&
      pagamentoMercadoPago?.external_reference &&
      pagamentoMercadoPago.external_reference !== externalReference
    ) {
      throw criarErro("Pagamento nao corresponde a referencia informada.", 403);
    }

    if (!pagamentoLocal) {
      pagamentoLocal = await pagamentosRepository.obterPagamentoRetorno({
        externalReference: pagamentoMercadoPago?.external_reference,
        preferenceId:
          pagamentoMercadoPago?.preference_id ||
          pagamentoMercadoPago?.metadata?.preference_id,
        usuarioId: usuario.id,
        perfil: usuario.perfil,
      });
    }

    if (!pagamentoLocal) {
      throw criarErro("Pagamento nao encontrado.", 404);
    }

    validarPagamentoOficialContraInterno(pagamentoMercadoPago, pagamentoLocal);

    const atualizado =
      await pagamentosRepository.processarPagamentoOficial(pagamentoMercadoPago);

    pagamentoLocal = await pagamentosRepository.buscarDetalhePorId(
      atualizado?.id || pagamentoLocal.id,
    );
    garantirAcessoPagamento(pagamentoLocal, usuario);

    return montarRespostaConfirmacao(pagamentoLocal);
  }

  if (!pagamentoLocal) {
    throw criarErro("Pagamento nao encontrado.", 404);
  }

  garantirAcessoPagamento(pagamentoLocal, usuario);

  if (pagamentoLocal.mercado_pago_payment_id) {
    const atualizado = await sincronizarPagamentoOficial(
      pagamentoLocal.mercado_pago_payment_id,
      pagamentoLocal,
    );
    pagamentoLocal = await pagamentosRepository.buscarDetalhePorId(
      atualizado?.id || pagamentoLocal.id,
    );
  }

  return montarRespostaConfirmacao(pagamentoLocal);
}

async function consultarStatus({ pagamentoId, externalReference, mpPaymentId, usuario }) {
  const pagamento = await pagamentosRepository.obterPagamentoParaUsuario({
    pagamentoId,
    externalReference,
    usuarioId: usuario.id,
    perfil: usuario.perfil,
  });

  if (!pagamento) {
    throw criarErro("Pagamento não encontrado.", 404);
  }

  const officialPaymentId = mpPaymentId || pagamento.mercado_pago_payment_id;
  let atualizado = pagamento;

  if (officialPaymentId) {
    atualizado = await sincronizarPagamentoOficial(officialPaymentId, pagamento);
  }

  return {
    sucesso: true,
    pagamento_id: atualizado?.id || pagamento.id,
    contrato_id: atualizado?.contrato_id || pagamento.contrato_id,
    status: atualizado?.status || pagamento.status,
    status_detail: atualizado?.status_detail || pagamento.status_detail,
    pago_em: atualizado?.pago_em || pagamento.pago_em,
  };
}

async function buscarDetalhe(id, usuario) {
  const pagamentoId = Number(id);

  if (!Number.isInteger(pagamentoId) || pagamentoId <= 0) {
    throw criarErro("Pagamento invalido.", 400);
  }

  const pagamento = await pagamentosRepository.buscarDetalhePorId(pagamentoId);
  garantirAcessoPagamento(pagamento, usuario);

  return pagamento;
}

async function consultarStatusPorId(id, usuario) {
  const pagamento = await buscarDetalhe(id, usuario);
  const officialPaymentId = pagamento.mercado_pago_payment_id;
  let atualizado = pagamento;

  if (officialPaymentId) {
    atualizado = await sincronizarPagamentoOficial(officialPaymentId, pagamento);
  }

  return {
    sucesso: true,
    pagamento_id: atualizado?.id || pagamento.id,
    contrato_id: atualizado?.contrato_id || pagamento.contrato_id,
    status: atualizado?.status || pagamento.status,
    status_detail: atualizado?.status_detail || pagamento.status_detail,
    pago_em: atualizado?.pago_em || pagamento.pago_em,
  };
}

async function listarPorContrato(contratoId, usuario) {
  const contratoIdNumber = Number(contratoId);

  if (!Number.isInteger(contratoIdNumber) || contratoIdNumber <= 0) {
    throw criarErro("Contrato invalido.", 400);
  }

  const contrato =
    await pagamentosRepository.buscarContratoParaPagamento(contratoIdNumber);

  garantirAcessoContratoFinanceiro(contrato, usuario);

  return pagamentosRepository.listarPorContrato(contratoIdNumber);
}

async function listarMeus(usuario) {
  return pagamentosRepository.listarMeusPorUsuario(usuario.id);
}

async function resumoFinanceiroUsuario(usuario) {
  return pagamentosRepository.resumoUsuarioFinanceiro(usuario.id);
}

async function resumoFinanceiroLocatario(usuario) {
  return pagamentosRepository.resumoLocatarioFinanceiro(usuario.id);
}

async function resumoFinanceiroProprietario(usuario) {
  if (!isProprietario(usuario)) {
    throw criarErro("Perfil nao autorizado para consultar recebimentos.", 403);
  }

  const resumo = await pagamentosRepository.resumoProprietarioFinanceiro(
    usuario.id,
  );

  if (!resumo) {
    throw criarErro("Proprietario nao encontrado.", 404);
  }

  return resumo;
}

async function recebimentosProprietario(usuario) {
  if (!isProprietario(usuario)) {
    throw criarErro("Perfil nao autorizado para consultar recebimentos.", 403);
  }

  return pagamentosRepository.listarRecebimentosPorProprietarioUsuario(
    usuario.id,
  );
}

async function resumoFinanceiroAdmin() {
  return pagamentosRepository.resumoAdminFinanceiro();
}

async function processarWebhook(req) {
  if (!mercadoPagoService.validarAssinaturaWebhook(req)) {
    throw criarErro("Assinatura inválida.", 401);
  }

  const topic = getWebhookTopic(req);
  const action = getWebhookAction(req);
  if (topic && topic !== "payment") {
    logWebhookSeguro({
      paymentId: null,
      status: "ignored",
      externalReference: null,
      action: action || topic,
    });
    return null;
  }

  const paymentId = obterMercadoPagoPaymentId(req);

  if (!paymentId) {
    logWebhookSeguro({
      paymentId: null,
      status: "ignored",
      externalReference: null,
      action: action || "missing_payment_id",
    });
    return null;
  }

  const resultado = await sincronizarPagamentoOficial(paymentId);

  logWebhookSeguro({
    paymentId,
    status: resultado?.status || "not_found",
    externalReference: resultado?.external_reference,
    action: action || "payment",
  });

  return resultado;
}

async function listarTodos() {
  return pagamentosRepository.listarTodos();
}

module.exports = {
  buscarDetalhe,
  consultarStatus,
  consultarStatusAluguelImovel,
  consultarStatusPorId,
  confirmarRetornoMercadoPago,
  criarPreferencia,
  listarMeus,
  listarPorContrato,
  listarTodos,
  obterMercadoPagoPaymentId,
  processarWebhook,
  recebimentosProprietario,
  resumoFinanceiroAdmin,
  resumoFinanceiroLocatario,
  resumoFinanceiroProprietario,
  resumoFinanceiroUsuario,
};
