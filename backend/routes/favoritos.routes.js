const express = require("express");

const router = express.Router();

const favoritosController = require("../controllers/favoritos.controller");
const verificarToken = require("../middlewares/auth.middleware");

router.get("/", verificarToken, favoritosController.listar);
router.post("/", verificarToken, favoritosController.adicionar);
router.delete("/:id", verificarToken, favoritosController.remover);

module.exports = router;
