function verificarAdmin(req, res, next) {
  return autorizarPerfis("admin")(req, res, next);
}

function autorizarPerfis(...perfisPermitidos) {
  const permitidos = perfisPermitidos.map((perfil) =>
    String(perfil || "").trim().toLowerCase(),
  );

  return function autorizar(req, res, next) {
    const perfil = String(req.usuario?.perfil || "").trim().toLowerCase();

    if (!permitidos.includes(perfil)) {
      return res.status(403).json({
        sucesso: false,
        mensagem: "Acesso negado.",
      });
    }

    return next();
  };
}

module.exports = verificarAdmin;
module.exports.autorizarPerfis = autorizarPerfis;
