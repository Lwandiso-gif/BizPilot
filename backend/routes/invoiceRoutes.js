
const express = require("express");
const router = express.Router();

const invoiceController = require("../controllers/invoiceController");
const authenticateToken = require("../middleware/authMiddleware");

// All invoice routes require authentication.
router.use(authenticateToken);

router.get("/", invoiceController.getInvoices);
router.get("/:id", invoiceController.getInvoiceById);
router.post("/", invoiceController.createInvoice);
router.patch("/:id/status", invoiceController.updateInvoiceStatus);
router.delete("/:id", invoiceController.deleteInvoice);

module.exports = router;
