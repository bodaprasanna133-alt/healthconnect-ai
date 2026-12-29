const crypto = require("crypto");

const OTP_EXPIRY_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;

function getOtpSecret() {
  const secret = process.env.OTP_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("OTP_SECRET or JWT_SECRET must be configured.");
  }
  return secret;
}

function normalizePhone(raw) {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  if (/^91[6-9]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return null;
}

function generateOtpCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

function hashOtp(code, contextKey) {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`${contextKey}:${String(code).trim()}`)
    .digest("hex");
}

function verifyOtpHash(code, contextKey, storedHash) {
  if (!code || !storedHash) return false;
  const computed = hashOtp(code, contextKey);
  const a = Buffer.from(computed, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getCooldownRemainingSeconds(lastSentAt) {
  if (!lastSentAt) return 0;
  const elapsed = (Date.now() - new Date(lastSentAt).getTime()) / 1000;
  const remaining = Math.ceil(OTP_RESEND_COOLDOWN_SECONDS - elapsed);
  return remaining > 0 ? remaining : 0;
}

module.exports = {
  OTP_EXPIRY_MINUTES,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  normalizePhone,
  generateOtpCode,
  hashOtp,
  verifyOtpHash,
  getCooldownRemainingSeconds,
};
