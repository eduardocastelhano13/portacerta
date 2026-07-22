const express = require("express");

const router = express.Router();

const controller = require("../controllers/locatarios.controller");
const verificarToken = require("../middlewares/auth.middleware");
const verificarAdmin = require("../middlewares/admin.middleware");

router.get("/", verificarToken, verificarAdmin, controller.listarTodos);

router.get("/:id", verificarToken, verificarAdmin, controller.buscarPorId);

router.put("/:id", verificarToken, verificarAdmin, controller.atualizar);

router.delete("/:id", verificarToken, verificarAdmin, controller.excluir);

module.exports = router;
