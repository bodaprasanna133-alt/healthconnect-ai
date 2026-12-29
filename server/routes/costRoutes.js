
const express = require("express");
const router = express.Router();

const authenticate = require("../middleware/authMiddleware");
const {
  searchMedicines,
  compareTreatmentCosts,
  getAvailableSchemes,
} = require("../controllers/costController");

router.use(authenticate);

router.get("/medicines", searchMedicines);
router.get("/treatments", compareTreatmentCosts);
router.get("/schemes", getAvailableSchemes);

module.exports = router;
