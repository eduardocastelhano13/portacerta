const express = require("express");
const router = express.Router();

const usuariosController = require("../controllers/usuarios.controller");
const verificarToken = require("../middlewares/auth.middleware");
const verificarAdmin = require("../middlewares/admin.middleware");
const uploadPerfil = require("../middlewares/uploadPerfil.middleware");
const {
  limiteLoginIp,
  limiteLogin,
  limiteCadastro,
} = require("../middlewares/rateLimit.middleware");

// Rotas públicas
router.post("/login", limiteLoginIp, limiteLogin, usuariosController.login);
router.post("/cadastro", limiteCadastro, usuariosController.cadastrar);

// Rotas protegidas
router.get("/perfil", verificarToken, (req, res) => {
  res.json({
    sucesso: true,
    mensagem: "Rota protegida!",
    usuario: req.usuario,
  });
});

router.get("/me", verificarToken, usuariosController.me);
router.put("/me", verificarToken, usuariosController.atualizarMe);
router.put(
  "/me/foto",
  verificarToken,
  uploadPerfil.single("foto"),
  usuariosController.atualizarFotoPerfil,
);
router.put("/senha", verificarToken, usuariosController.alterarSenha);
router.get(
  "/configuracoes",
  verificarToken,
  usuariosController.buscarConfiguracoes,
);
router.put(
  "/configuracoes",
  verificarToken,
  usuariosController.salvarConfiguracoes,
);

router.get("/", verificarToken, verificarAdmin, usuariosController.listarTodos);
router.get("/:id", verificarToken, verificarAdmin, usuariosController.buscarPorId);
router.put("/:id", verificarToken, verificarAdmin, usuariosController.atualizar);
router.delete("/:id", verificarToken, verificarAdmin, usuariosController.excluir);

module.exports = router;
