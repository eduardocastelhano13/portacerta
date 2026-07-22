const multer = require("multer");
const path = require("path");
const crypto = require("crypto");

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, "backend/uploads");
  },

  filename(req, file, cb) {
    const nome = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${path
      .extname(file.originalname)
      .toLowerCase()}`;

    cb(null, nome);
  },
});

module.exports = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 1,
  },
  fileFilter(req, file, cb) {
    const extensao = path.extname(file.originalname).toLowerCase();

    if (extensao !== ".pdf" || file.mimetype !== "application/pdf") {
      return cb(new Error("Arquivo inválido. Envie um PDF."));
    }

    return cb(null, true);
  },
});
