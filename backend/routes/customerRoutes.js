
const express = require("express");
const router = express.Router();

const customerController = require("../controllers/customerController");
const authenticateToken = require("../middleware/authMiddleware");

// All customer routes require authentication.
router.use(authenticateToken);

router.get("/", customerController.getCustomers);
router.get("/:id", customerController.getCustomerById);
router.post("/", customerController.createCustomer);
router.put("/:id", customerController.updateCustomer);
router.delete("/:id", customerController.deleteCustomer);

module.exports = router;
