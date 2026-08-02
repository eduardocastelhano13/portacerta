require("dotenv").config({ quiet: true });

const contratosRoutes = require("./routes/contratos.routes");
const path = require("path");
const locatariosRoutes = require("./routes/locatarios.routes");
const proprietariosRoutes = require("./routes/proprietarios.routes");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const multer = require("multer");
const morgan = require("morgan");
const visitasRoutes = require("./routes/visitas.routes");
const usuariosRoutes = require("./routes/usuarios.routes");
const authRoutes = require("./routes/auth.routes");
const favoritosRoutes = require("./routes/favoritos.routes");
const imoveisRoutes = require("./routes/imoveis.routes");
const pagamentosRoutes = require("./routes/pagamentos.routes");
const adminRoutes = require("./routes/admin.routes");
const dashboardRoutes = require("./routes/dashboard.routes");
const avaliacoesRoutes = require("./routes/avaliacoes.routes");
const privacidadeRoutes = require("./routes/privacidade.routes");
const { limiteGlobalApi } = require("./middlewares/rateLimit.middleware");
const { sanitizePublicMessage } = require("./utils/publicErrors");

const app = express();
const emProducao = process.env.NODE_ENV === "production";
const trustProxy = Number(process.env.TRUST_PROXY ?? (emProducao ? 1 : 0));

app.set("trust proxy", Number.isFinite(trustProxy) ? trustProxy : 0);

function listarOrigensPermitidas() {
  const origens = new Set(
    String(process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((origem) => origem.trim())
      .filter(Boolean),
  );

  origens.add("https://portacerta.com.br");
  origens.add("https://www.portacerta.com.br");

  if (process.env.FRONTEND_URL) {
    origens.add(process.env.FRONTEND_URL.replace(/\/$/, ""));
  }

  if (!emProducao) {
    origens.add("http://localhost:3000");
    origens.add("http://localhost:5500");
    origens.add("http://127.0.0.1:3000");
    origens.add("http://127.0.0.1:5500");
  }

  return origens;
}

const origensPermitidas = listarOrigensPermitidas();
const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);

    const origemNormalizada = origin.replace(/\/$/, "");

    if (origensPermitidas.has(origemNormalizada)) {
      return callback(null, true);
    }

    return callback(new Error("ORIGEM_CORS_BLOQUEADA"));
  },
  methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Accept"],
  optionsSuccessStatus: 204,
};

app.disable("x-powered-by");
morgan.token("safe-url", (req) =>
  String(req.originalUrl || req.url || "").replace(
    /(token=)[^&]+/gi,
    "$1[redacted]",
  ).replace(/(\/reset-password\/)[^/?]+/gi, "$1[redacted]"),
);

app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    referrerPolicy: {
      policy: emProducao
        ? "strict-origin-when-cross-origin"
        : "no-referrer-when-downgrade",
    },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://cdnjs.cloudflare.com",
        ],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          "https://fonts.googleapis.com",
          "https://cdnjs.cloudflare.com",
        ],
        fontSrc: [
          "'self'",
          "https://fonts.gstatic.com",
          "https://cdnjs.cloudflare.com",
        ],
        imgSrc: [
          "'self'",
          "data:",
          "blob:",
        ],
        connectSrc: [
          "'self'",
          ...Array.from(origensPermitidas),
        ],
        frameSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
  }),
);
app.use(
  morgan(":method :safe-url :status :response-time ms - :res[content-length]"),
);
app.use(cors(corsOptions));
app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || "100kb" }));
app.use(
  express.urlencoded({
    extended: true,
    limit: process.env.URLENCODED_BODY_LIMIT || "100kb",
  }),
);
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/pages", express.static(path.join(__dirname, "..", "pages")));
app.get("/pages/reset-password/index.html", (req, res) => {
  const token = String(req.query?.token || "").trim();
  const query = token ? `?token=${encodeURIComponent(token)}` : "";

  return res.redirect(302, `/pages/redefinir-senha/index.html${query}`);
});
app.use("/css", express.static(path.join(__dirname, "..", "css")));
app.use("/js", express.static(path.join(__dirname, "..", "js")));
app.use("/assets", express.static(path.join(__dirname, "..", "assets")));
app.use("/api", limiteGlobalApi);
app.use("/api/contratos", contratosRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/usuarios", usuariosRoutes);
app.use("/api/favoritos", favoritosRoutes);
app.use("/api/imoveis", imoveisRoutes);
app.use("/api/pagamentos", pagamentosRoutes);
app.use("/api/privacidade", privacidadeRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/avaliacoes", avaliacoesRoutes);
app.use("/api/proprietarios", proprietariosRoutes);
app.use("/api/locatarios", locatariosRoutes);
app.use("/api/visitas", visitasRoutes);

app.get("/", (req, res) => {
  res.json({
    status: "online",
    mensagem: "Porta Certa online.",
  });
});

app.use("/api", (req, res) =>
  res.status(404).json({
    sucesso: false,
    mensagem: "Nao encontramos o recurso solicitado.",
  }),
);

app.use((req, res) =>
  res.status(404).json({
    sucesso: false,
    mensagem: "Nao encontramos o recurso solicitado.",
  }),
);

app.use((error, req, res, next) => {
  if (!error) {
    return next();
  }

  if (error.type === "entity.too.large") {
    return res.status(413).json({
      sucesso: false,
      mensagem: "Payload muito grande.",
    });
  }

  if (String(error.message || "") === "ORIGEM_CORS_BLOQUEADA") {
    return res.status(403).json({
      sucesso: false,
      mensagem: "Nao foi possivel concluir sua solicitacao.",
    });
  }

  const isUploadError =
    error instanceof multer.MulterError ||
    String(error.message || "").includes("Formato") ||
    String(error.message || "").includes("Arquivo");
  const mensagem =
    error.code === "LIMIT_FILE_SIZE"
      ? "O arquivo excede o tamanho permitido."
      : isUploadError
        ? sanitizePublicMessage(error.message, "Arquivo invalido.")
        : "Algo deu errado. Tente novamente.";

  return res.status(isUploadError ? 400 : 500).json({
    sucesso: false,
    mensagem,
  });
});

module.exports = app;

