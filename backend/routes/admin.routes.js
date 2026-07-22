const express = require("express");
const router = express.Router();

const adminController = require("../controllers/admin.controller");
const authMiddleware = require("../middlewares/auth.middleware");
const verificarAdmin = require("../middlewares/admin.middleware");

// Dashboard
router.get(
  "/dashboard",
  authMiddleware,
  verificarAdmin,
  adminController.dashboard,
);
router.get(
  "/configuracoes",
  authMiddleware,
  verificarAdmin,
  adminController.buscarConfiguracoes,
);
router.put(
  "/configuracoes",
  authMiddleware,
  verificarAdmin,
  adminController.salvarConfiguracoes,
);
router.get(
  "/financeiro/resumo",
  authMiddleware,
  verificarAdmin,
  adminController.resumoFinanceiro,
);
router.get(
  "/financeiro/transacoes",
  authMiddleware,
  verificarAdmin,
  adminController.transacoesFinanceiras,
);
router.get(
  "/dashboard/proprietario",
  authMiddleware,
  adminController.dashboardProprietario,
);
module.exports = router;
