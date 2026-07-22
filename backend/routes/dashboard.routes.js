const express = require("express");
const router = express.Router();

const dashboardController = require("../controllers/dashboard.controller");
const verificarToken = require("../middlewares/auth.middleware");

router.get("/stats", dashboardController.stats);
router.get("/usuario", verificarToken, dashboardController.usuario);

module.exports = router;
