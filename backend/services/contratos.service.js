const imoveisRepository = require("../repositories/imoveis.repository");
const proprietariosRepository = require("../repositories/proprietarios.repository");
const locatariosRepository = require("../repositories/locatarios.repository");
const contratosRepository = require("../repositories/contratos.repository");

async function listarTodos() {
  return await contratosRepository.listarTodos();
}

async function listarMeus(usuarioId) {
  const locatario = await locatariosRepository.buscarPorUsuarioId(usuarioId);

  if (locatario) {
    return await contratosRepository.listarMeusPorLocatario(locatario.id);
  }

  const proprietario = await proprietariosRepository.buscarPorUsuarioId(
    usuarioId,
  );

  if (!proprietario) {
    return [];
  }

  return await contratosRepository.listarMeusPorProprietario(proprietario.id);
}

async function buscarPorId(id, usuario = null) {
  const contrato = await contratosRepository.buscarPorId(id);

  if (!contrato || !usuario) {
    return contrato;
  }

  if (String(usuario.perfil || "").toLowerCase() === "admin") {
    return contrato;
  }

  const locatario = await locatariosRepository.buscarPorUsuarioId(usuario.id);

  if (locatario && Number(contrato.id_locatario) === Number(locatario.id)) {
    return contrato;
  }

  const proprietario = await proprietariosRepository.buscarPorUsuarioId(
    usuario.id,
  );

  if (
    proprietario &&
    Number(contrato.id_proprietario) === Number(proprietario.id)
  ) {
    return contrato;
  }

  const erro = new Error("Voce nao tem permissao para acessar este contrato.");
  erro.status = 403;
  throw erro;
}

async function cadastrar(dados) {
  // Valida imóvel
  const imovel = await imoveisRepository.buscarPorId(dados.id_imovel);

  if (!imovel) {
    throw new Error("Imóvel não encontrado.");
  }

  // Valida proprietário
  const proprietario = await proprietariosRepository.buscarPorId(
    dados.id_proprietario,
  );

  if (!proprietario) {
    throw new Error("Proprietário não encontrado.");
  }

  // Valida locatário
  const locatario = await locatariosRepository.buscarPorId(dados.id_locatario);

  if (!locatario) {
    throw new Error("Locatário não encontrado.");
  }

  // Validação das datas
  const dataInicio = new Date(dados.data_inicio);
  const dataFim = new Date(dados.data_fim);

  if (isNaN(dataInicio.getTime())) {
    throw new Error("Data de início inválida.");
  }

  if (isNaN(dataFim.getTime())) {
    throw new Error("Data de término inválida.");
  }

  if (dataInicio >= dataFim) {
    throw new Error("A data de início deve ser anterior à data de término.");
  }

  // Verifica contrato ativo
  const contratoAtivo = await contratosRepository.contratoAtivoPorImovel(
    dados.id_imovel,
  );

  if (contratoAtivo) {
    throw new Error("Este imóvel já possui um contrato ativo.");
  }

  // Cadastra
  const id = await contratosRepository.cadastrar(dados);

  // Atualiza status do imóvel
  if (dados.status && dados.status.toLowerCase() === "ativo") {
    await imoveisRepository.atualizarStatus(dados.id_imovel, "Alugado");
  }

  return id;
}

async function atualizar(id, dados) {
  const contrato = await contratosRepository.buscarPorId(id);

  if (!contrato) {
    throw new Error("Contrato não encontrado.");
  }

  // Validação das datas
  const dataInicio = new Date(dados.data_inicio);
  const dataFim = new Date(dados.data_fim);

  if (isNaN(dataInicio.getTime())) {
    throw new Error("Data de início inválida.");
  }

  if (isNaN(dataFim.getTime())) {
    throw new Error("Data de término inválida.");
  }

  if (dataInicio >= dataFim) {
    throw new Error("A data de início deve ser anterior à data de término.");
  }

  await contratosRepository.atualizar(id, dados);

  // Atualiza status do imóvel
  if (dados.status && dados.status.toLowerCase() === "ativo") {
    await imoveisRepository.atualizarStatus(dados.id_imovel, "Alugado");
  }

  if (
    dados.status &&
    (dados.status.toLowerCase() === "finalizado" ||
      dados.status.toLowerCase() === "cancelado")
  ) {
    await imoveisRepository.atualizarStatus(dados.id_imovel, "Disponível");
  }

  return {
    sucesso: true,
    mensagem: "Contrato atualizado com sucesso!",
  };
}

async function excluir(id) {
  await contratosRepository.excluir(id);

  return {
    sucesso: true,
    mensagem: "Contrato removido com sucesso!",
  };
}

module.exports = {
  listarTodos,
  listarMeus,
  buscarPorId,
  cadastrar,
  atualizar,
  excluir,
};
