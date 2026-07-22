const express = require("express");

const privacidadeController = require("../controllers/privacidade.controller");
const verificarToken = require("../middlewares/auth.middleware");

const router = express.Router();

router.get("/termos-status", verificarToken, privacidadeController.termosStatus);
router.post("/aceite", verificarToken, privacidadeController.aceitarTermos);
router.get("/exportar", verificarToken, privacidadeController.exportarMeusDados);
router.delete(
  "/minha-conta",
  verificarToken,
  privacidadeController.excluirMinhaConta,
);

module.exports = router;
