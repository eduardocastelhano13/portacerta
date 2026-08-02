const express = require("express");
const router = express.Router();

const dashboardController = require("../controllers/dashboard.controller");
const verificarToken = require("../middlewares/auth.middleware");
const { autorizarPerfis } = require("../middlewares/admin.middleware");

router.get("/stats", dashboardController.stats);
router.get(
  "/locatario",
  verificarToken,
  autorizarPerfis("locatario"),
  dashboardController.locatario,
);

module.exports = router;
