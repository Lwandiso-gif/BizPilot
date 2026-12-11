
const express = require("express");
const router = express.Router();

const authController = require("../controllers/authController");
const authenticateToken = require("../middleware/authMiddleware");

// Public routes
router.post("/register", authController.register);
router.post("/login", authController.login);

// Protected route
router.get("/me", authenticateToken, (req, res) => {
    res.status(200).json({
        success: true,
        message: "Authentication verified successfully.",
        user: {
            id: req.user.userId,
            email: req.user.email
        },
        business: {
            id: req.user.businessId,
            name: req.user.businessName,
            role: req.user.role
        }
    });
});

module.exports = router;
