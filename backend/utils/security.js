function normalizarTexto(valor, limite = 255) {
  return String(valor || "").trim().slice(0, limite);
}

function normalizarEmail(valor) {
  return normalizarTexto(valor, 254).toLowerCase();
}

function somenteDigitos(valor, limite = 32) {
  return String(valor || "").replace(/\D/g, "").slice(0, limite);
}

function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function senhaForte(senha) {
  return (
    typeof senha === "string" &&
    senha.length >= 8 &&
    senha.length <= 128 &&
    /[A-Z]/.test(senha) &&
    /[a-z]/.test(senha) &&
    /\d/.test(senha)
  );
}

function obterBcryptRounds() {
  const rounds = Number(process.env.BCRYPT_ROUNDS || 10);
  return Number.isInteger(rounds) && rounds >= 10 && rounds <= 14 ?rounds : 10;
}

function perfilPublicoPermitido(perfil) {
  return ["usuario", "proprietario", "locatario"].includes(
    String(perfil || "").trim().toLowerCase(),
  );
}

function normalizarPerfilPublico(perfil) {
  const normalizado = String(perfil || "usuario").trim().toLowerCase();
  return perfilPublicoPermitido(normalizado) ?normalizado : null;
}

module.exports = {
  normalizarTexto,
  normalizarEmail,
  somenteDigitos,
  emailValido,
  senhaForte,
  obterBcryptRounds,
  perfilPublicoPermitido,
  normalizarPerfilPublico,
};
