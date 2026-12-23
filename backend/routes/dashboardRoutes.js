
const express = require("express");
const router = express.Router();

const authenticateToken = require("../middleware/authMiddleware");
const { getDashboardStats } = require("../controllers/dashboardController");

// GET /api/dashboard/stats
router.get("/stats", authenticateToken, getDashboardStats);

module.exports = router;
