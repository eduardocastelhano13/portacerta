const express = require("express");

const router = express.Router();

const contratosController = require("../controllers/contratos.controller");

const verificarToken = require("../middlewares/auth.middleware");
const verificarAdmin = require("../middlewares/admin.middleware");

const upload = require("../config/multer");

// Listar todos os contratos
router.get("/", verificarToken, verificarAdmin, contratosController.listarTodos);

// Listar contratos do proprietario autenticado
router.get("/meus", verificarToken, contratosController.meus);

// Buscar contrato por ID
router.get("/:id", verificarToken, contratosController.buscarPorId);

// Cadastrar contrato com upload do PDF
router.post(
  "/",
  verificarToken,
  verificarAdmin,
  upload.single("contrato"),
  contratosController.cadastrar,
);

// Atualizar contrato
router.put("/:id", verificarToken, verificarAdmin, contratosController.atualizar);

// Excluir contrato
router.delete("/:id", verificarToken, verificarAdmin, contratosController.excluir);

module.exports = router;
