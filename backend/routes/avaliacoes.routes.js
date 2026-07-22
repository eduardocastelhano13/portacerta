const express = require("express");

const router = express.Router();
const avaliacoesController = require("../controllers/avaliacoes.controller");
const verificarToken = require("../middlewares/auth.middleware");

router.get("/minhas", verificarToken, avaliacoesController.minhas);
router.put("/:id", verificarToken, avaliacoesController.atualizar);
router.delete("/:id", verificarToken, avaliacoesController.excluir);

module.exports = router;
