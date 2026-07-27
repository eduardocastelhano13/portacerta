const crypto = require("crypto");
const visitasRepository = require("../repositories/visitas.repository");
const imoveisRepository = require("../repositories/imoveis.repository");
const locatariosRepository = require("../repositories/locatarios.repository");
const proprietariosRepository = require("../repositories/proprietarios.repository");
const usuarioRepository = require("../repositories/usuario.repository");

const HORARIOS_PADRAO = [
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
  "17:00",
  "18:00",
];

const STATUS_DB = {
  pendente: "PENDENTE",
  aceita: "APROVADA",
  recusada: "RECUSADA",
  cancelada: "CANCELADA",
  concluida: "CONCLUIDA",
};

async function listarTodos() {
  return await visitasRepository.listarTodos();
}

function criarErroAcesso(mensagem) {
  const erro = new Error(mensagem);
  erro.status = 403;
  return erro;
}

function criarErroValidacao(mensagem, status = 400) {
  const erro = new Error(mensagem);
  erro.status = status;
  return erro;
}

function normalizarTexto(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function normalizarData(valor) {
  return String(valor || "").trim().slice(0, 10);
}

function normalizarHorario(valor) {
  const horario = String(valor || "").trim();
  const match = horario.match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
  return match ? `${match[1]}:${match[2]}` : "";
}

function imovelEstaDisponivel(status) {
  const normalizado = normalizarTexto(status);
  return normalizado === "disponivel" || normalizado.includes("dispon");
}

function perfilPodeAgendar(usuario) {
  const perfil = normalizarTexto(usuario?.perfil);
  return perfil === "usuario" || perfil === "locatario";
}

function perfilAdmin(usuario) {
  return normalizarTexto(usuario?.perfil) === "admin";
}

function usuarioEstaIndisponivel(usuario) {
  const statusIndisponiveis = new Set([
    "removido",
    "removida",
    "bloqueado",
    "bloqueada",
    "inativo",
    "inativa",
    "excluido",
    "excluida",
    "suspenso",
    "suspensa",
  ]);

  return (
    Number(usuario?.conta_excluida || 0) === 1 ||
    Number(usuario?.ativo ?? 1) === 0 ||
    Number(usuario?.bloqueado || 0) === 1 ||
    Number(usuario?.removido || 0) === 1 ||
    Number(usuario?.inativo || 0) === 1 ||
    statusIndisponiveis.has(normalizarTexto(usuario?.status))
  );
}

function perfilPodeReceberVisita(usuario, locatario = null) {
  const perfil = normalizarTexto(usuario?.perfil);

  if (["admin", "administrador"].includes(perfil)) return false;
  if (perfil === "usuario" || perfil === "locatario") return true;

  return Boolean(locatario);
}

function validarId(id, nome = "id") {
  const numero = Number(id);
  if (!Number.isInteger(numero) || numero <= 0) {
    throw criarErroValidacao(`Informe um ${nome} valido.`);
  }
  return numero;
}

function montarDataHora(data, horario) {
  return new Date(`${data}T${horario}:00`);
}

function validarDataHorario(data, horario) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    throw criarErroValidacao("Informe uma data valida.");
  }

  if (!HORARIOS_PADRAO.includes(horario)) {
    throw criarErroValidacao("Informe um horario disponivel.");
  }

  const dataHora = montarDataHora(data, horario);

  if (Number.isNaN(dataHora.getTime()) || dataHora <= new Date()) {
    throw criarErroValidacao("A visita deve ser agendada para uma data e horario futuros.");
  }
}

function validarDataHorarioAdmin(data, horario) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    throw criarErroValidacao("Informe uma data valida.", 422);
  }

  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(horario)) {
    throw criarErroValidacao("Informe um horario valido.", 422);
  }

  const dataHora = montarDataHora(data, horario);

  if (Number.isNaN(dataHora.getTime()) || dataHora <= new Date()) {
    throw criarErroValidacao("A data da visita nao pode estar no passado.", 422);
  }
}

function gerarCodigoVisitaAdmin() {
  const random = crypto.randomBytes(3).toString("hex").toUpperCase();

  return `VIS-ADM-${Date.now()}-${random}`;
}

function normalizarStatusDb(status) {
  const normalizado = normalizarTexto(status);
  return STATUS_DB[normalizado] || String(status || "").toUpperCase();
}

async function obterLocatarioParaUsuario(usuario) {
  let locatario = await locatariosRepository.buscarPorUsuarioId(usuario.id);

  if (!locatario) {
    await locatariosRepository.criar(usuario.id);
    locatario = await locatariosRepository.buscarPorUsuarioId(usuario.id);
  }

  return locatario;
}

async function garantirPermissaoNaVisita(visita, usuario) {
  if (!usuario) throw criarErroAcesso("Voce precisa estar autenticado.");
  if (perfilAdmin(usuario)) return;

  const proprietario = await proprietariosRepository.buscarPorUsuarioId(
    usuario.id,
  );

  if (
    !proprietario ||
    Number(visita.id_proprietario || visita.proprietario_id) !==
      Number(proprietario.id)
  ) {
    throw criarErroAcesso("Voce nao tem permissao para alterar esta visita.");
  }
}

async function garantirPermissaoCancelarVisita(visita, usuario) {
  if (!usuario) {
    throw criarErroAcesso("Voce precisa estar autenticado.");
  }

  if (perfilAdmin(usuario)) return;

  const locatario = await locatariosRepository.buscarPorUsuarioId(usuario.id);

  if (locatario && Number(visita.id_locatario) === Number(locatario.id)) {
    return;
  }

  throw criarErroAcesso("Voce nao tem permissao para cancelar esta visita.");
}

async function garantirPermissaoVisualizarVisita(visita, usuario) {
  if (!usuario || perfilAdmin(usuario)) return;

  const locatario = await locatariosRepository.buscarPorUsuarioId(usuario.id);
  if (locatario && Number(visita.id_locatario) === Number(locatario.id)) return;

  const proprietario = await proprietariosRepository.buscarPorUsuarioId(
    usuario.id,
  );
  if (
    proprietario &&
    Number(visita.id_proprietario || visita.proprietario_id) ===
      Number(proprietario.id)
  ) {
    return;
  }

  throw criarErroAcesso("Voce nao tem permissao para acessar esta visita.");
}

async function buscarPorId(id, usuario = null) {
  const visita = await visitasRepository.buscarPorId(validarId(id));

  if (visita && usuario) {
    await garantirPermissaoVisualizarVisita(visita, usuario);
  }

  return visita;
}

async function listarMinhas(usuario) {
  if (!usuario) throw criarErroAcesso("Voce precisa estar autenticado.");

  if (perfilAdmin(usuario)) {
    return await visitasRepository.listarTodos();
  }

  const locatario = await locatariosRepository.buscarPorUsuarioId(usuario.id);

  if (locatario) {
    return await visitasRepository.listarPorLocatario(locatario.id);
  }

  return [];
}

async function listarMinhasDoProprietario(usuario) {
  if (!usuario) throw criarErroAcesso("Voce precisa estar autenticado.");

  if (perfilAdmin(usuario)) {
    return await visitasRepository.listarTodos();
  }

  const proprietario = await proprietariosRepository.buscarPorUsuarioId(
    usuario.id,
  );

  if (!proprietario) {
    throw criarErroAcesso("Apenas proprietarios podem acessar estas visitas.");
  }

  return await visitasRepository.listarPorProprietario(proprietario.id);
}

async function cadastrar(dados, usuario) {
  if (!usuario) throw criarErroAcesso("Voce precisa estar autenticado.");
  if (!perfilPodeAgendar(usuario)) {
    throw criarErroAcesso("Apenas usuarios e locatarios podem agendar visitas.");
  }

  const idImovel = validarId(
    dados.id_imovel || dados.imovel_id || dados.imovelId,
    "imovel",
  );
  const imovel = await imoveisRepository.buscarPorId(idImovel);

  if (!imovel) {
    throw criarErroValidacao("Imovel nao encontrado.", 404);
  }

  if (!imovelEstaDisponivel(imovel.status)) {
    throw criarErroValidacao("Este imovel nao esta disponivel para visitas.");
  }

  const proprietario = await proprietariosRepository.buscarPorId(
    imovel.proprietario_id,
  );

  if (!proprietario) {
    throw criarErroValidacao("Proprietario nao encontrado.", 404);
  }

  if (Number(proprietario.usuario_id) === Number(usuario.id)) {
    throw criarErroAcesso("Proprietario nao pode agendar visita para o proprio imovel.");
  }

  const dataVisita = normalizarData(dados.data_visita || dados.data);
  const horario = normalizarHorario(dados.horario || dados.hora);
  validarDataHorario(dataVisita, horario);

  const locatario = await obterLocatarioParaUsuario(usuario);
  if (!locatario) {
    throw criarErroAcesso("Nao foi possivel vincular o usuario ao agendamento.");
  }

  const solicitacaoAtiva = await visitasRepository.buscarSolicitacaoAtiva(
    imovel.id,
    locatario.id,
    dataVisita,
    horario,
  );

  if (solicitacaoAtiva) {
    throw criarErroValidacao(
      "Voce ja possui uma visita ativa para este imovel neste horario.",
      409,
    );
  }

  const horarioOcupado = await visitasRepository.buscarHorarioOcupado(
    imovel.id,
    dataVisita,
    horario,
  );

  if (horarioOcupado) {
    throw criarErroValidacao("Este horario ja esta ocupado para o imovel.", 409);
  }

  const usuarioCompleto = await usuarioRepository.buscarComSenhaPorId(usuario.id);
  const telefone = String(dados.telefone || usuarioCompleto?.telefone || "")
    .trim()
    .slice(0, 30);
  const quantidadePessoas = Math.max(
    1,
    Math.min(99, Number.parseInt(dados.quantidade_pessoas || dados.quantidadePessoas || 1, 10) || 1),
  );
  const prazo = new Date();
  prazo.setHours(prazo.getHours() + 48);

  return await visitasRepository.cadastrar({
    codigo: `VIS-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    id_imovel: imovel.id,
    id_locatario: locatario.id,
    id_proprietario: proprietario.id,
    criado_por: usuario.id,
    origem: "SITE",
    data_visita: dataVisita,
    horario,
    telefone,
    quantidade_pessoas: quantidadePessoas,
    observacoes: String(dados.observacoes || dados.observacao || "")
      .trim()
      .slice(0, 1000),
    observacao_interna: null,
    prazo_resposta: prazo,
    status: "PENDENTE",
  });
}

async function agendarPorAdmin(dados, administrador, contexto = {}) {
  if (!administrador) throw criarErroAcesso("Voce precisa estar autenticado.");
  if (!perfilAdmin(administrador)) {
    throw criarErroAcesso("Apenas administradores podem agendar visitas.");
  }

  const idImovel = validarId(
    dados.imovel_id || dados.id_imovel || dados.imovelId,
    "imovel",
  );
  const idUsuario = validarId(
    dados.usuario_id || dados.usuarioId,
    "usuario",
  );
  const imovel = await imoveisRepository.buscarPorId(idImovel);

  if (!imovel) {
    throw criarErroValidacao("Imovel nao encontrado.", 404);
  }

  if (!imovelEstaDisponivel(imovel.status)) {
    throw criarErroValidacao("Este imovel nao esta disponivel para visita.", 400);
  }

  const proprietario = await proprietariosRepository.buscarPorId(
    imovel.proprietario_id,
  );

  if (!proprietario) {
    throw criarErroValidacao("Proprietario nao encontrado.", 404);
  }

  const usuarioDestino = await usuarioRepository.buscarComSenhaPorId(idUsuario);

  if (!usuarioDestino) {
    throw criarErroValidacao("Usuario nao encontrado.", 404);
  }

  if (usuarioEstaIndisponivel(usuarioDestino)) {
    throw criarErroValidacao("Este usuario nao pode receber uma visita.", 400);
  }

  let locatario = await locatariosRepository.buscarPorUsuarioId(usuarioDestino.id);

  if (!perfilPodeReceberVisita(usuarioDestino, locatario)) {
    throw criarErroValidacao("Este usuario nao pode receber uma visita.", 400);
  }

  if (Number(proprietario.usuario_id) === Number(usuarioDestino.id)) {
    throw criarErroValidacao("Este usuario nao pode receber uma visita.", 400);
  }

  if (!locatario) {
    locatario = await obterLocatarioParaUsuario(usuarioDestino);
  }

  if (!locatario) {
    throw criarErroValidacao("Nao foi possivel vincular o usuario a visita.", 422);
  }

  const dataVisita = normalizarData(dados.data_visita || dados.data);
  const horario = normalizarHorario(dados.horario || dados.hora);
  validarDataHorarioAdmin(dataVisita, horario);

  const solicitacaoAtiva = await visitasRepository.buscarSolicitacaoAtiva(
    imovel.id,
    locatario.id,
    dataVisita,
    horario,
  );

  if (solicitacaoAtiva) {
    throw criarErroValidacao(
      "Ja existe uma visita ativa para este usuario nesse horario.",
      409,
    );
  }

  const horarioConflitante = await visitasRepository.buscarConflitoHorarioImovel(
    imovel.id,
    dataVisita,
    horario,
    60,
  );

  if (horarioConflitante) {
    throw criarErroValidacao(
      "Ja existe uma visita agendada para este imovel nesse horario.",
      409,
    );
  }

  const visitaId = await visitasRepository.cadastrarPorAdminComAuditoria(
    {
      codigo: gerarCodigoVisitaAdmin(),
      id_imovel: imovel.id,
      id_locatario: locatario.id,
      id_proprietario: proprietario.id,
      criado_por: administrador.id,
      criado_por_admin_id: administrador.id,
      origem: "ADMIN",
      data_visita: dataVisita,
      horario,
      telefone: String(usuarioDestino.telefone || "").trim().slice(0, 30),
      quantidade_pessoas: 1,
      observacoes: String(dados.observacoes || dados.observacao || "")
        .trim()
        .slice(0, 1000),
      observacao_interna: null,
      prazo_resposta: null,
      status: "APROVADA",
    },
    {
      administrador_id: administrador.id,
      usuario_alvo_id: usuarioDestino.id,
      ip_origem: contexto.ipOrigem,
      user_agent: contexto.userAgent,
    },
  );

  return {
    sucesso: true,
    mensagem: "Visita agendada e aprovada com sucesso.",
    id: visitaId,
  };
}

async function atualizar(id, dados) {
  const visita = await visitasRepository.buscarPorId(validarId(id));

  if (!visita) {
    throw criarErroValidacao("Visita nao encontrada.", 404);
  }

  await visitasRepository.atualizar(id, {
    ...visita,
    ...dados,
    status: normalizarStatusDb(dados.status || visita.status),
  });

  return {
    sucesso: true,
    mensagem: "Visita atualizada com sucesso.",
  };
}

async function excluir(id, usuario) {
  return await cancelar(id, "Cancelada pelo usuario.", usuario);
}

async function listarPendentes() {
  return await visitasRepository.listarPendentes();
}

async function listarPorProprietario(id, usuario = null) {
  const idProprietario = validarId(id, "proprietario");

  if (usuario && !perfilAdmin(usuario)) {
    const proprietario = await proprietariosRepository.buscarPorUsuarioId(
      usuario.id,
    );

    if (!proprietario || Number(proprietario.id) !== Number(idProprietario)) {
      throw criarErroAcesso("Voce nao tem permissao para acessar estas visitas.");
    }
  }

  return await visitasRepository.listarPorProprietario(idProprietario);
}

async function listarPorLocatario(id, usuario = null) {
  const idLocatario = validarId(id, "locatario");

  if (usuario && !perfilAdmin(usuario)) {
    const locatario = await locatariosRepository.buscarPorUsuarioId(usuario.id);

    if (!locatario || Number(locatario.id) !== Number(idLocatario)) {
      throw criarErroAcesso("Voce nao tem permissao para acessar estas visitas.");
    }
  }

  return await visitasRepository.listarPorLocatario(idLocatario);
}

async function mudarStatus(id, usuario, statusAtualPermitido, novoStatus, mensagem) {
  const visita = await visitasRepository.buscarPorId(validarId(id));

  if (!visita) {
    throw criarErroValidacao("Visita nao encontrada.", 404);
  }

  await garantirPermissaoNaVisita(visita, usuario);

  if (visita.status !== statusAtualPermitido) {
    throw criarErroValidacao(`Somente visitas ${statusAtualPermitido} podem ser alteradas assim.`);
  }

  await visitasRepository.atualizarStatus(id, STATUS_DB[novoStatus]);

  return { sucesso: true, mensagem };
}

async function aprovar(id, usuario) {
  return await mudarStatus(
    id,
    usuario,
    "pendente",
    "aceita",
    "Visita aceita com sucesso.",
  );
}

async function aceitar(id, usuario) {
  return await aprovar(id, usuario);
}

async function recusar(id, motivo, usuario) {
  const visita = await visitasRepository.buscarPorId(validarId(id));

  if (!visita) {
    throw criarErroValidacao("Visita nao encontrada.", 404);
  }

  await garantirPermissaoNaVisita(visita, usuario);

  if (visita.status !== "pendente") {
    throw criarErroValidacao("Somente visitas pendentes podem ser recusadas.");
  }

  await visitasRepository.atualizarStatus(id, "RECUSADA", {
    motivo_recusa: String(motivo || "").trim().slice(0, 500) || null,
  });

  return {
    sucesso: true,
    mensagem: "Visita recusada.",
  };
}

async function cancelar(id, motivo, usuario) {
  const visita = await visitasRepository.buscarPorId(validarId(id));

  if (!visita) {
    throw criarErroValidacao("Visita nao encontrada.", 404);
  }

  await garantirPermissaoCancelarVisita(visita, usuario);

  if (!["pendente", "aceita"].includes(visita.status)) {
    throw criarErroValidacao("Esta visita nao pode mais ser cancelada.");
  }

  await visitasRepository.atualizarStatus(id, "CANCELADA", {
    motivo_cancelamento: String(motivo || "").trim().slice(0, 500) || null,
  });

  return {
    sucesso: true,
    mensagem: "Visita cancelada.",
  };
}

async function realizar(id, usuario) {
  return await mudarStatus(
    id,
    usuario,
    "aceita",
    "concluida",
    "Visita concluida com sucesso.",
  );
}

async function concluir(id, usuario) {
  return await realizar(id, usuario);
}

async function listarHorariosDoImovel(idImovel, data, usuario = null) {
  validarId(idImovel, "imovel");
  const imovel = await imoveisRepository.buscarPorId(idImovel);

  if (!imovel) {
    throw criarErroValidacao("Imovel nao encontrado.", 404);
  }

  if (!imovelEstaDisponivel(imovel.status)) {
    throw criarErroValidacao("Este imovel nao esta disponivel para visitas.");
  }

  const dataVisita = normalizarData(data);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dataVisita)) {
    throw criarErroValidacao("Informe uma data valida.");
  }

  const ocupados = new Set(
    await visitasRepository.listarHorariosOcupados(idImovel, dataVisita),
  );
  const agora = new Date();

  const horarios = HORARIOS_PADRAO.map((horario) => {
    const passado = montarDataHora(dataVisita, horario) <= agora;
    const ocupado = ocupados.has(horario);

    return {
      horario,
      disponivel: !passado && !ocupado,
      ocupado,
      passado,
    };
  });

  return {
    sucesso: true,
    imovel_id: Number(idImovel),
    data: dataVisita,
    horarios,
  };
}

module.exports = {
  HORARIOS_PADRAO,
  listarTodos,
  buscarPorId,
  listarMinhas,
  listarMinhasDoProprietario,
  cadastrar,
  agendarPorAdmin,
  atualizar,
  excluir,

  listarPendentes,
  listarPorProprietario,
  listarPorLocatario,
  listarHorariosDoImovel,

  aprovar,
  aceitar,
  recusar,
  cancelar,
  realizar,
  concluir,
};
