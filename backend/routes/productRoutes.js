
const express = require("express");
const router = express.Router();

const productController = require("../controllers/productController");
const authenticateToken = require("../middleware/authMiddleware");

// All product routes require authentication.
router.use(authenticateToken);

// Retrieve products
router.get("/", productController.getProducts);

// Retrieve one product
router.get("/:id", productController.getProductById);

// Create product
router.post("/", productController.createProduct);

// Update product
router.put("/:id", productController.updateProduct);

// Delete product
router.delete("/:id", productController.deleteProduct);

// Activate or deactivate product
router.patch("/:id/status", productController.updateProductStatus);

module.exports = router;
