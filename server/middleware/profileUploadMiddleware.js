const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const multer = require("multer");

const PROFILE_UPLOAD_DIR =
  process.env.PROFILE_UPLOAD_DIR ||
  path.resolve(__dirname, "../uploads/profiles");

fs.mkdirSync(PROFILE_UPLOAD_DIR, { recursive: true });

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, PROFILE_UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase() || ".jpg";
    const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
    const unique = crypto.randomBytes(12).toString("hex");
    cb(null, `profile-${req.user?.userId || "user"}-${unique}${safeExt}`);
  },
});

const uploadProfilePhoto = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(String(file.mimetype || "").toLowerCase())) {
      const err = new Error("Only JPEG, PNG, and WebP images are allowed.");
      err.statusCode = 400;
      return cb(err, false);
    }
    return cb(null, true);
  },
});

module.exports = {
  PROFILE_UPLOAD_DIR,
  uploadProfilePhoto,
};
