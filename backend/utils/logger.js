const LEVELS = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
};

function getConfiguredLevel() {
  const configured = String(process.env.LOG_LEVEL || "").trim().toLowerCase();

  if (Object.prototype.hasOwnProperty.call(LEVELS, configured)) {
    return configured;
  }

  return process.env.NODE_ENV === "production" ? "info" : "info";
}

function shouldLog(level) {
  return LEVELS[level] <= LEVELS[getConfiguredLevel()];
}

function sanitizeForLog(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 4) return "[truncated]";

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      status: value.status,
      code: value.code || value.codigo,
      etapa: value.etapa,
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForLog(item, depth + 1));
  }

  if (typeof value === "string") {
    return value
      .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[cpf redacted]")
      .replace(/\b(?:APP_USR|TEST)-[A-Za-z0-9_-]+\b/g, "[mp-key redacted]")
      .replace(/\bBearer\s+[A-Za-z0-9._-]+\b/gi, "Bearer [redacted]")
      .replace(
        /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
        "[jwt redacted]",
      );
  }

  if (typeof value === "object") {
    return Object.entries(value).reduce((acc, [key, item]) => {
      const normalizedKey = key.toLowerCase();
      const isSensitive =
        normalizedKey.includes("token") ||
        normalizedKey.includes("authorization") ||
        normalizedKey.includes("password") ||
        normalizedKey.includes("senha") ||
        normalizedKey.includes("secret") ||
        normalizedKey.includes("jwt") ||
        normalizedKey.includes("public_key") ||
        normalizedKey.includes("publickey") ||
        normalizedKey.includes("access_token") ||
        normalizedKey.includes("card") ||
        normalizedKey.includes("cpf");

      acc[key] = isSensitive ? "[redacted]" : sanitizeForLog(item, depth + 1);
      return acc;
    }, {});
  }

  return value;
}

function write(stream, level, message, meta) {
  if (!shouldLog(level)) return;

  const parts = [
    `[${new Date().toISOString()}]`,
    level.toUpperCase(),
    String(message || "").trim(),
  ].filter(Boolean);

  if (meta !== undefined) {
    parts.push(JSON.stringify(sanitizeForLog(meta)));
  }

  stream.write(`${parts.join(" ")}\n`);
}

module.exports = {
  error(message, meta) {
    write(process.stderr, "error", message, meta);
  },
  warn(message, meta) {
    write(process.stderr, "warn", message, meta);
  },
  info(message, meta) {
    write(process.stdout, "info", message, meta);
  },
  sanitizeForLog,
};
