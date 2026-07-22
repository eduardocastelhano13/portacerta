const TERMOS_VERSION = String(process.env.LGPD_TERMS_VERSION || "1.0").trim();
const PRIVACY_CONTACT_EMAIL = String(
  process.env.LGPD_PRIVACY_EMAIL || "privacidade@portacerta.com.br",
).trim();

module.exports = {
  TERMOS_VERSION,
  PRIVACY_CONTACT_EMAIL,
};
