const express = require("express");

const router = express.Router();

const proprietariosController = require("../controllers/proprietarios.controller");
const avaliacoesController = require("../controllers/avaliacoes.controller");
const verificarToken = require("../middlewares/auth.middleware");
const verificarAdmin = require("../middlewares/admin.middleware");
const { autorizarPerfis } = require("../middlewares/admin.middleware");

router.get("/:id/avaliacoes", avaliacoesController.listarPorProprietario);

router.post("/:id/avaliacoes", verificarToken, avaliacoesController.criar);

router.get("/", verificarToken, verificarAdmin, proprietariosController.listarTodos);

router.get(
  "/financeiro/resumo",
  verificarToken,
  autorizarPerfis("proprietario"),
  proprietariosController.resumoFinanceiro,
);

router.get(
  "/financeiro/recebimentos",
  verificarToken,
  autorizarPerfis("proprietario"),
  proprietariosController.recebimentosFinanceiros,
);

router.get(
  "/:id/imoveis",
  verificarToken,
  verificarAdmin,
  proprietariosController.listarImoveis,
);

router.get("/:id", verificarToken, verificarAdmin, proprietariosController.buscarPorId);

router.put("/:id", verificarToken, verificarAdmin, proprietariosController.atualizar);

router.delete("/:id", verificarToken, verificarAdmin, proprietariosController.excluir);

module.exports = router;
