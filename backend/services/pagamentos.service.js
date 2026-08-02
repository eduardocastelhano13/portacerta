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

function calcularValoresMensalidade(
  contrato,
  numeroParcela,
  comissaoJaReservada,
) {
  const totalCentavos = Math.round(Number(contrato.valor_aluguel || 0) * 100);

  if (!Number.isFinite(totalCentavos) || totalCentavos <= 0) {
    throw criarErro("Contrato sem valor valido para pagamento.", 409);
  }

  const cobraComissao =
    Number(numeroParcela) === 1 && !Boolean(comissaoJaReservada);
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

  const date = parseDateOnly(value);
  if (Number.isNaN(date.getTime())) return null;

  const pad = (part) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDateOnly(value) {
  if (value instanceof Date) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }

  const texto = String(value || "").trim();
  const match = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (match) {
    return new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
    );
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return date;

  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function ultimoDiaMes(ano, mesZeroBased) {
  return new Date(ano, mesZeroBased + 1, 0).getDate();
}

function criarDataMensal(dataInicio, offsetMeses, diaVencimento) {
  const ano = dataInicio.getFullYear();
  const mes = dataInicio.getMonth() + offsetMeses;
  const dataBase = new Date(ano, mes, 1);
  const ultimoDia = ultimoDiaMes(dataBase.getFullYear(), dataBase.getMonth());
  const dia = Math.min(Math.max(1, diaVencimento), ultimoDia);

  return new Date(dataBase.getFullYear(), dataBase.getMonth(), dia);
}

function getReferenciaMesPorParcela(contrato, numeroParcela) {
  const dataInicio = parseDateOnly(contrato.data_inicio || Date.now());

  if (Number.isNaN(dataInicio.getTime())) {
    return new Date().toISOString().slice(0, 7);
  }

  const dataReferencia = criarDataMensal(
    dataInicio,
    Math.max(0, Number(numeroParcela || 1) - 1),
    dataInicio.getDate(),
  );

  return formatDateOnly(dataReferencia).slice(0, 7);
}

function getReferenciaMes(contrato) {
  return getReferenciaMesPorParcela(contrato, 1);
}

function getDiaVencimentoContrato(contrato, dataInicio) {
  const diaInformado = Number(
    contrato?.dia_vencimento ??
      contrato?.diaVencimento ??
      contrato?.vencimento_dia,
  );

  if (Number.isInteger(diaInformado) && diaInformado >= 1 && diaInformado <= 31) {
    return diaInformado;
  }

  return dataInicio.getDate();
}

function contratoPodeGerarMensalidade(contrato) {
  const status = normalizarStatusContrato(contrato?.status);

  return ["ativo", "aguardando_pagamento"].includes(status);
}

function gerarParcelasContrato(contrato) {
  const dataInicio = parseDateOnly(contrato?.data_inicio);

  if (Number.isNaN(dataInicio.getTime())) {
    throw criarErro("Contrato sem data de inicio valida.", 409);
  }

  const dataFim = contrato?.data_fim ? parseDateOnly(contrato.data_fim) : null;
  const diaVencimento = getDiaVencimentoContrato(contrato, dataInicio);
  const parcelas = [];
  const limiteParcelas = 120;

  for (let offset = 0; offset < limiteParcelas; offset += 1) {
    const vencimento = criarDataMensal(dataInicio, offset, diaVencimento);

    if (dataFim && !Number.isNaN(dataFim.getTime()) && vencimento > dataFim) {
      break;
    }

    const numeroParcela = offset + 1;
    parcelas.push({
      numero_parcela: numeroParcela,
      referencia_mes: getReferenciaMesPorParcela(contrato, numeroParcela),
      vencimento: formatDateOnly(vencimento),
    });

    if (!dataFim) {
      const dataLimitePadrao = criarDataMensal(dataInicio, 11, diaVencimento);
      if (vencimento >= dataLimitePadrao) break;
    }
  }

  return parcelas.length
    ? parcelas
    : [
        {
          numero_parcela: 1,
          referencia_mes: getReferenciaMesPorParcela(contrato, 1),
          vencimento: formatDateOnly(dataInicio),
        },
      ];
}

function normalizarStatusContrato(status) {
  return normalizarStatus(status).replace(/\s+/g, "_");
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
    overdue: "Atrasado",
  };

  return mapa[String(status || "").toLowerCase()] || "Nao confirmado";
}

function statusExibicaoPagamento(pagamento) {
  const status = String(pagamento?.status || "pending").toLowerCase();
  const vencimento = parseDateOnly(pagamento?.vencimento);
  const hoje = parseDateOnly(new Date());

  if (
    status !== "approved" &&
    !["cancelled", "canceled", "refunded", "charged_back"].includes(status) &&
    vencimento &&
    !Number.isNaN(vencimento.getTime()) &&
    vencimento < hoje
  ) {
    return "overdue";
  }

  return status;
}

function normalizarPagamentoResposta(pagamento) {
  if (!pagamento) return pagamento;

  const statusExibicao = statusExibicaoPagamento(pagamento);

  return {
    ...pagamento,
    status_exibicao: statusExibicao,
    status_traduzido: traduzirStatusPagamento(statusExibicao),
  };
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

  const metadata = payment.metadata || {};
  const comparacoes = [
    ["pagamento_id", pagamento.id],
    ["contrato_id", pagamento.contrato_id],
    ["imovel_id", pagamento.imovel_id],
    ["locatario_id", pagamento.locatario_id],
    ["proprietario_id", pagamento.proprietario_id],
    ["referencia_mes", pagamento.referencia_mes],
    ["numero_parcela", pagamento.numero_parcela],
    ["tipo_pagamento", pagamento.tipo_pagamento],
  ];

  for (const [campo, esperado] of comparacoes) {
    const recebido = metadata?.[campo];

    if (
      recebido !== undefined &&
      recebido !== null &&
      recebido !== "" &&
      String(recebido) !== String(esperado ?? "")
    ) {
      throw criarErro("Pagamento nao corresponde a mensalidade registrada.", 403);
    }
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
  const referenciaMes = pagamento.referencia_mes || getReferenciaMes(contrato);
  const numeroParcela = Number(pagamento.numero_parcela || 1);
  const title = `Aluguel ${referenciaMes} - ${tituloImovel || `Imovel ${imovelId}`}`.trim();
  const emailPagador = validarEmailPagador(contrato);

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
        id: String(pagamento.id),
        title,
        description: `Mensalidade ${numeroParcela} do contrato ${contrato.id}`,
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
      imovel_id: imovelId,
      proprietario_id: pagamento.proprietario_id || contrato.id_proprietario,
      locatario_id: pagamento.locatario_id || contrato.id_locatario,
      referencia_mes: referenciaMes,
      numero_parcela: numeroParcela,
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
    referencia_mes: pagamento.referencia_mes,
    numero_parcela: pagamento.numero_parcela,
    vencimento: pagamento.vencimento,
    valor_total: pagamento.valor_total,
    tipo_pagamento: pagamento.tipo_pagamento,
    preference_id: pagamento.mercado_pago_preference_id,
    preferenceId: pagamento.mercado_pago_preference_id,
    initPoint,
    checkout_url: pagamento.checkout_url,
    sandbox_checkout_url: pagamento.sandbox_checkout_url,
  };
}

function pagamentoTemPreferenciaReutilizavel(pagamento) {
  const status = String(pagamento?.status || "").toLowerCase();

  return (
    ["pending", "in_process"].includes(status) &&
    Boolean(pagamento?.mercado_pago_preference_id) &&
    Boolean(pagamento?.checkout_url || pagamento?.sandbox_checkout_url)
  );
}

function contratoDaMensalidade(pagamento) {
  return {
    id: pagamento.contrato_id,
    codigo: pagamento.contrato_codigo,
    status: pagamento.contrato_status,
    data_inicio: pagamento.data_inicio,
    data_fim: pagamento.data_fim,
    valor_aluguel:
      pagamento.contrato_valor_aluguel ||
      pagamento.valor_aluguel ||
      pagamento.imovel_valor ||
      pagamento.valor_total,
    id_imovel: pagamento.imovel_id,
    imovel_id: pagamento.imovel_id,
    imovel: pagamento.imovel,
    id_locatario: pagamento.locatario_id,
    id_proprietario: pagamento.proprietario_id,
    locatario_usuario_id: pagamento.locatario_usuario_id,
    locatario_email: pagamento.locatario_email,
    locatario_nome: pagamento.locatario_nome,
    proprietario_usuario_id: pagamento.proprietario_usuario_id,
    proprietario_nome: pagamento.proprietario_nome,
  };
}

async function prepararPagamentoParaCriarPreferenciaComLock(
  connection,
  pagamento,
) {
  const precisaNovaIdempotencia =
    !pagamento.idempotency_key ||
    (pagamento.mercado_pago_preference_id &&
      !pagamentoTemPreferenciaReutilizavel(pagamento));
  const externalReference =
    pagamento.external_reference || `pc_pagamento_${crypto.randomUUID()}`;
  const idempotencyKey = precisaNovaIdempotencia
    ? crypto.randomUUID()
    : pagamento.idempotency_key;

  await pagamentosRepository.prepararPagamentoParaPreferencia(
    connection,
    pagamento.id,
    {
      externalReference,
      idempotencyKey,
    },
  );

  return {
    ...pagamento,
    external_reference: pagamento.external_reference || externalReference,
    idempotency_key: idempotencyKey,
    status: ["approved", "refunded", "charged_back"].includes(
      String(pagamento.status || "").toLowerCase(),
    )
      ? pagamento.status
      : "pending",
  };
}

async function garantirMensalidadesDoContratoComLock(
  connection,
  contrato,
  { somentePrimeira = false } = {},
) {
  if (!contrato) {
    throw criarErro("Contrato nao encontrado.", 404);
  }

  if (!contratoPodeGerarMensalidade(contrato)) {
    return { criadas: 0, ignorado: true, motivo: "status_contrato" };
  }

  const parcelas = gerarParcelasContrato(contrato);
  const parcelasDesejadas = somentePrimeira ? parcelas.slice(0, 1) : parcelas;
  const existentes =
    await pagamentosRepository.listarMensalidadesExistentesPorContrato(
      connection,
      contrato.id,
    );
  const porReferencia = new Map(
    existentes
      .filter((pagamento) => pagamento.referencia_mes)
      .map((pagamento) => [String(pagamento.referencia_mes), pagamento]),
  );
  let comissaoReservada =
    Number(contrato.comissao_primeiro_pagamento_cobrada || 0) === 1 ||
    existentes.some(
      (pagamento) =>
        Number(pagamento.valor_comissao || 0) > 0 ||
        pagamento.tipo_pagamento === "primeiro_pagamento_comissao",
    ) ||
    (await pagamentosRepository.existePrimeiroPagamentoComissaoAprovado(
      connection,
      contrato.id,
    ));
  let criadas = 0;

  for (const parcela of parcelasDesejadas) {
    if (porReferencia.has(parcela.referencia_mes)) continue;

    const existente =
      await pagamentosRepository.buscarPagamentoPorContratoReferenciaComLock(
        connection,
        contrato.id,
        parcela.referencia_mes,
      );

    if (existente) {
      porReferencia.set(parcela.referencia_mes, existente);
      continue;
    }

    const valores = calcularValoresMensalidade(
      contrato,
      parcela.numero_parcela,
      comissaoReservada,
    );

    await pagamentosRepository.criarPagamento(connection, {
      contrato_id: contrato.id,
      usuario_id: contrato.locatario_usuario_id,
      locatario_id: contrato.id_locatario,
      proprietario_id: contrato.id_proprietario,
      imovel_id: contrato.imovel_id || contrato.id_imovel,
      tipo: "aluguel",
      metodo: null,
      status: "pending",
      ambiente: mercadoPagoService.getMercadoPagoEnvironment(),
      external_reference: `pc_pagamento_${crypto.randomUUID()}`,
      idempotency_key: crypto.randomUUID(),
      referencia_mes: parcela.referencia_mes,
      numero_parcela: parcela.numero_parcela,
      vencimento: parcela.vencimento,
      ...valores,
    });

    criadas += 1;

    if (Number(valores.valor_comissao || 0) > 0) {
      comissaoReservada = true;
    }
  }

  return { criadas, ignorado: false };
}

async function garantirMensalidadesDoContrato(contratoId) {
  const contratoIdNumber = Number(contratoId);

  if (!Number.isInteger(contratoIdNumber) || contratoIdNumber <= 0) {
    throw criarErro("Contrato invalido.", 400);
  }

  return pagamentosRepository.withPaymentTransaction(async (connection) => {
    const contrato =
      await pagamentosRepository.buscarContratoParaPagamentoComLock(
        connection,
        contratoIdNumber,
      );

    return garantirMensalidadesDoContratoComLock(connection, contrato);
  });
}

async function garantirMensalidadesContratosDoLocatario(usuarioId) {
  const contratos =
    await pagamentosRepository.listarContratosGeraveisPorLocatarioUsuario(
      usuarioId,
    );
  let criadas = 0;

  for (const contrato of contratos) {
    const resultado = await garantirMensalidadesDoContrato(contrato.id);
    criadas += Number(resultado?.criadas || 0);
  }

  return { contratos: contratos.length, criadas };
}

async function garantirMensalidadesContratosDoProprietario(usuarioId) {
  const contratos =
    await pagamentosRepository.listarContratosGeraveisPorProprietarioUsuario(
      usuarioId,
    );
  let criadas = 0;

  for (const contrato of contratos) {
    const resultado = await garantirMensalidadesDoContrato(contrato.id);
    criadas += Number(resultado?.criadas || 0);
  }

  return { contratos: contratos.length, criadas };
}

async function garantirMensalidadesTodosContratosGeraveis() {
  const contratos = await pagamentosRepository.listarContratosGeraveisTodos();
  let criadas = 0;

  for (const contrato of contratos) {
    const resultado = await garantirMensalidadesDoContrato(contrato.id);
    criadas += Number(resultado?.criadas || 0);
  }

  return { contratos: contratos.length, criadas };
}

async function criarPreferenciaMercadoPago(resultado) {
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

async function criarPreferenciaPorProximaMensalidade({
  contratoIdNumber,
  imovelIdNumber,
  usuario,
}) {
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

        await garantirMensalidadesDoContratoComLock(connection, contrato);

        const mensalidade =
          await pagamentosRepository.buscarProximaMensalidadeCobravelComLock(
            connection,
            contrato.id,
            usuario.id,
          );

        if (!mensalidade) {
          throw criarErro("Nao ha mensalidade pendente para este contrato.", 409);
        }

        if (pagamentoTemPreferenciaReutilizavel(mensalidade)) {
          return {
            contrato,
            pagamento: mensalidade,
            existente: true,
          };
        }

        const pagamentoPreparado =
          await prepararPagamentoParaCriarPreferenciaComLock(
            connection,
            mensalidade,
          );

        return {
          contrato,
          pagamento: pagamentoPreparado,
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

  return criarPreferenciaMercadoPago(resultado);
}

async function criarPreferenciaPorMensalidade({ pagamentoId, usuario }) {
  const perfil = String(usuario?.perfil || "").toLowerCase();

  if (perfil !== "locatario") {
    throw criarErro("Perfil nao autorizado para pagar mensalidade.", 403);
  }

  const pagamentoIdNumber = Number(pagamentoId);

  if (!Number.isInteger(pagamentoIdNumber) || pagamentoIdNumber <= 0) {
    throw criarErro("Mensalidade invalida.", 400);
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
        const mensalidade =
          await pagamentosRepository.buscarMensalidadeParaPreferenciaComLock(
            connection,
            pagamentoIdNumber,
          );

        if (!mensalidade) {
          throw criarErro("Mensalidade nao encontrada.", 404);
        }

        garantirContratoPagavel(contratoDaMensalidade(mensalidade), usuario);

        if (Number(mensalidade.locatario_usuario_id) !== Number(usuario.id)) {
          throw criarErro("Voce nao tem permissao para pagar esta mensalidade.", 403);
        }

        const status = String(mensalidade.status || "").toLowerCase();

        if (["approved", "refunded", "charged_back"].includes(status)) {
          throw criarErro("Esta mensalidade nao esta disponivel para pagamento.", 409);
        }

        if (pagamentoTemPreferenciaReutilizavel(mensalidade)) {
          return {
            contrato: contratoDaMensalidade(mensalidade),
            pagamento: mensalidade,
            existente: true,
          };
        }

        const pagamentoPreparado =
          await prepararPagamentoParaCriarPreferenciaComLock(
            connection,
            mensalidade,
          );

        return {
          contrato: contratoDaMensalidade(mensalidade),
          pagamento: pagamentoPreparado,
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

  return criarPreferenciaMercadoPago(resultado);
}

async function criarPreferencia({ contratoId, imovelId, usuario }) {
  const perfil = String(usuario?.perfil || "").toLowerCase();

  if (perfil !== "locatario") {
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

  return criarPreferenciaPorProximaMensalidade({
    contratoIdNumber,
    imovelIdNumber,
    usuario,
  });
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

  const pagamentoStatusExibicao = statusExibicaoPagamento({
    status: row.pagamento_status,
    vencimento: row.vencimento,
  });

  return {
    sucesso: true,
    imovel_id: imovelIdNumber,
    estado: mapearEstadoAluguel(row, usuario),
    contrato_id: row.contrato_id || null,
    contrato_status: row.contrato_status || null,
    pagamento_id: row.pagamento_id || null,
    pagamento_status: row.pagamento_status || null,
    pagamento_status_exibicao: row.pagamento_id ? pagamentoStatusExibicao : null,
    referencia_mes: row.referencia_mes || null,
    numero_parcela: row.numero_parcela || null,
    vencimento: row.vencimento || null,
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
  const statusExibicao = statusExibicaoPagamento(pagamento);

  return {
    sucesso: true,
    status: pagamento.status || "pending",
    status_exibicao: statusExibicao,
    status_traduzido: traduzirStatusPagamento(statusExibicao),
    status_detail: pagamento.status_detail || null,
    pagamento_id: pagamento.id,
    mercado_pago_payment_id: pagamento.mercado_pago_payment_id || null,
    preference_id: pagamento.mercado_pago_preference_id || null,
    contrato_id: pagamento.contrato_id || null,
    contrato_codigo: pagamento.contrato_codigo || null,
    referencia_mes: pagamento.referencia_mes || null,
    numero_parcela: pagamento.numero_parcela || null,
    vencimento: pagamento.vencimento || null,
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
    status_exibicao: statusExibicaoPagamento(atualizado || pagamento),
    status_detail: atualizado?.status_detail || pagamento.status_detail,
    referencia_mes: atualizado?.referencia_mes || pagamento.referencia_mes,
    numero_parcela: atualizado?.numero_parcela || pagamento.numero_parcela,
    vencimento: atualizado?.vencimento || pagamento.vencimento,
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

  return normalizarPagamentoResposta(pagamento);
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
    status_exibicao: statusExibicaoPagamento(atualizado || pagamento),
    status_detail: atualizado?.status_detail || pagamento.status_detail,
    referencia_mes: atualizado?.referencia_mes || pagamento.referencia_mes,
    numero_parcela: atualizado?.numero_parcela || pagamento.numero_parcela,
    vencimento: atualizado?.vencimento || pagamento.vencimento,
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

  await garantirMensalidadesDoContrato(contratoIdNumber);

  return (await pagamentosRepository.listarPorContrato(contratoIdNumber)).map(
    normalizarPagamentoResposta,
  );
}

async function listarMeus(usuario) {
  await garantirMensalidadesContratosDoLocatario(usuario.id);

  return (await pagamentosRepository.listarMeusPorUsuario(usuario.id)).map(
    normalizarPagamentoResposta,
  );
}

async function listarMensalidades(usuario) {
  const perfil = String(usuario?.perfil || "").toLowerCase();

  if (perfil === "admin") {
    await garantirMensalidadesTodosContratosGeraveis();

    return (await pagamentosRepository.listarMensalidadesTodas()).map(
      normalizarPagamentoResposta,
    );
  }

  if (perfil !== "locatario") {
    throw criarErro("Perfil nao autorizado para consultar mensalidades.", 403);
  }

  await garantirMensalidadesContratosDoLocatario(usuario.id);

  return (
    await pagamentosRepository.listarMensalidadesPorLocatarioUsuario(usuario.id)
  ).map(normalizarPagamentoResposta);
}

async function resumoFinanceiroLocatario(usuario) {
  await garantirMensalidadesContratosDoLocatario(usuario.id);

  const resumo = await pagamentosRepository.resumoLocatarioFinanceiro(usuario.id);
  const mensalidades = (
    await pagamentosRepository.listarMensalidadesPorLocatarioUsuario(usuario.id)
  ).map(normalizarPagamentoResposta);
  const proximoPagamento =
    mensalidades.find((pagamento) =>
      ["pending", "in_process", "overdue", "rejected"].includes(
        pagamento.status_exibicao,
      ),
    ) || null;

  return {
    ...resumo,
    proximo_pagamento: proximoPagamento,
    historico: mensalidades,
    mensalidades,
  };
}

async function resumoFinanceiroProprietario(usuario) {
  if (!isProprietario(usuario)) {
    throw criarErro("Perfil nao autorizado para consultar recebimentos.", 403);
  }

  await garantirMensalidadesContratosDoProprietario(usuario.id);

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

  await garantirMensalidadesContratosDoProprietario(usuario.id);

  return (
    await pagamentosRepository.listarRecebimentosPorProprietarioUsuario(
      usuario.id,
    )
  ).map(normalizarPagamentoResposta);
}

async function resumoFinanceiroAdmin() {
  await garantirMensalidadesTodosContratosGeraveis();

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
  await garantirMensalidadesTodosContratosGeraveis();

  return (await pagamentosRepository.listarTodos()).map(
    normalizarPagamentoResposta,
  );
}

module.exports = {
  buscarDetalhe,
  consultarStatus,
  consultarStatusAluguelImovel,
  consultarStatusPorId,
  confirmarRetornoMercadoPago,
  criarPreferencia,
  criarPreferenciaPorMensalidade,
  garantirMensalidadesDoContrato,
  garantirMensalidadesTodosContratosGeraveis,
  listarMeus,
  listarMensalidades,
  listarPorContrato,
  listarTodos,
  obterMercadoPagoPaymentId,
  processarWebhook,
  recebimentosProprietario,
  resumoFinanceiroAdmin,
  resumoFinanceiroLocatario,
  resumoFinanceiroProprietario,
};
