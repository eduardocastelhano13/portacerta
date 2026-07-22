const express = require("express");

const router = express.Router();

const visitasController = require("../controllers/visitas.controller");
const verificarToken = require("../middlewares/auth.middleware");
const verificarAdmin = require("../middlewares/admin.middleware");

router.get("/", verificarToken, verificarAdmin, visitasController.listarTodos);
router.post("/", verificarToken, visitasController.cadastrar);

router.get("/minhas", verificarToken, visitasController.listarMinhas);
router.get(
  "/proprietario",
  verificarToken,
  visitasController.listarMinhasProprietario,
);
router.get(
  "/imovel/:id/horarios",
  verificarToken,
  visitasController.listarHorariosImovel,
);
router.get(
  "/status/pendentes",
  verificarToken,
  verificarAdmin,
  visitasController.listarPendentes,
);
router.get(
  "/proprietario/:id",
  verificarToken,
  visitasController.listarPorProprietario,
);
router.get(
  "/locatario/:id",
  verificarToken,
  visitasController.listarPorLocatario,
);

router.put("/:id", verificarToken, verificarAdmin, visitasController.atualizar);
router.put("/:id/aceitar", verificarToken, visitasController.aceitar);
router.put("/:id/recusar", verificarToken, visitasController.recusar);
router.put("/:id/concluir", verificarToken, visitasController.concluir);
router.put("/:id/cancelar", verificarToken, visitasController.cancelar);
router.delete("/:id", verificarToken, visitasController.excluir);

router.patch("/:id/aprovar", verificarToken, visitasController.aprovar);
router.patch("/:id/aceitar", verificarToken, visitasController.aceitar);
router.patch("/:id/recusar", verificarToken, visitasController.recusar);
router.patch("/:id/cancelar", verificarToken, visitasController.cancelar);
router.patch("/:id/realizar", verificarToken, visitasController.realizar);
router.patch("/:id/concluir", verificarToken, visitasController.concluir);

router.get("/:id", verificarToken, visitasController.buscarPorId);

module.exports = router;
