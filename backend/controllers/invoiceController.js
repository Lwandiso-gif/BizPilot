
const { pool } = require("../config/db");
const crypto = require("crypto");

// =====================================
// HELPERS
// =====================================

function sendError(res, status, message) {
    return res.status(status).json({
        success: false,
        message
    });
}

function validPositiveNumber(value) {
    return Number.isFinite(Number(value)) && Number(value) > 0;
}

function validNonNegativeNumber(value) {
    return Number.isFinite(Number(value)) && Number(value) >= 0;
}

function generateInvoiceNumber() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const random = crypto.randomBytes(3).toString("hex").toUpperCase();

    return `INV-${year}${month}${day}-${random}`;
}

// =====================================
// GET ALL INVOICES
// =====================================

exports.getInvoices = async (req, res) => {
    try {
        const businessId = req.user.businessId;

        const search = String(req.query.search || "").trim();
        const status = String(req.query.status || "").toUpperCase();

        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(
            100,
            Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
        );

        const offset = (page - 1) * limit;

        const allowedStatuses = [
            "DRAFT",
            "SENT",
            "PARTIALLY_PAID",
            "PAID",
            "OVERDUE",
            "CANCELLED"
        ];

        let where = "WHERE i.business_id = ?";
        const values = [businessId];

        if (search) {
            where += ` AND (
                i.invoice_number LIKE ?
                OR c.full_name LIKE ?
                OR c.email LIKE ?
            )`;

            const term = `%${search}%`;
            values.push(term, term, term);
        }

        if (status && allowedStatuses.includes(status)) {
            where += " AND i.status = ?";
            values.push(status);
        }

        const [countRows] = await pool.execute(
            `SELECT COUNT(*) AS total
             FROM invoices i
             INNER JOIN customers c ON c.id = i.customer_id
             ${where}`,
            values
        );

        const [invoices] = await pool.execute(
            `SELECT
                i.id,
                i.invoice_number,
                i.customer_id,
                c.full_name AS customer_name,
                c.email AS customer_email,
                i.issue_date,
                i.due_date,
                i.status,
                i.subtotal,
                i.tax_amount,
                i.discount_amount,
                i.total_amount,
                i.created_at
             FROM invoices i
             INNER JOIN customers c ON c.id = i.customer_id
             ${where}
             ORDER BY i.created_at DESC
             LIMIT ? OFFSET ?`,
            [...values, limit, offset]
        );

        return res.json({
            success: true,
            invoices,
            pagination: {
                page,
                limit,
                total: Number(countRows[0].total),
                totalPages: Math.ceil(Number(countRows[0].total) / limit)
            }
        });

    } catch (error) {
        console.error("Get invoices error:", error);
        return sendError(res, 500, "Unable to retrieve invoices.");
    }
};

// =====================================
// GET ONE INVOICE
// =====================================

exports.getInvoiceById = async (req, res) => {
    try {
        const businessId = req.user.businessId;
        const invoiceId = req.params.id;

        const [invoices] = await pool.execute(
            `SELECT
                i.*,
                c.full_name AS customer_name,
                c.email AS customer_email,
                c.phone AS customer_phone,
                c.address AS customer_address,
                c.city AS customer_city
             FROM invoices i
             INNER JOIN customers c ON c.id = i.customer_id
             WHERE i.id = ? AND i.business_id = ?
             LIMIT 1`,
            [invoiceId, businessId]
        );

        if (!invoices.length) {
            return sendError(res, 404, "Invoice not found.");
        }

        const [items] = await pool.execute(
            `SELECT
                id,
                product_id,
                description,
                quantity,
                unit_price,
                tax_rate,
                line_total
             FROM invoice_items
             WHERE invoice_id = ?
             ORDER BY id ASC`,
            [invoiceId]
        );

        return res.json({
            success: true,
            invoice: {
                ...invoices[0],
                items
            }
        });

    } catch (error) {
        console.error("Get invoice error:", error);
        return sendError(res, 500, "Unable to retrieve invoice.");
    }
};

// =====================================
// CREATE INVOICE
// =====================================

exports.createInvoice = async (req, res) => {
    let connection;

    try {
        const businessId = req.user.businessId;

        const {
            customer_id,
            issue_date,
            due_date,
            items,
            discount_amount = 0,
            notes = ""
        } = req.body;

        if (!customer_id || !issue_date) {
            return sendError(
                res,
                400,
                "Customer and invoice issue date are required."
            );
        }

        if (!Array.isArray(items) || items.length === 0) {
            return sendError(
                res,
                400,
                "An invoice must contain at least one item."
            );
        }

        if (items.length > 100) {
            return sendError(
                res,
                400,
                "An invoice cannot contain more than 100 items."
            );
        }

        if (!validNonNegativeNumber(discount_amount)) {
            return sendError(res, 400, "Invalid discount amount.");
        }

        if (due_date && due_date < issue_date) {
            return sendError(
                res,
                400,
                "Due date cannot be before the issue date."
            );
        }

        // Validate customer belongs to this business.
        const [customers] = await pool.execute(
            `SELECT id
             FROM customers
             WHERE id = ? AND business_id = ?
             LIMIT 1`,
            [customer_id, businessId]
        );

        if (!customers.length) {
            return sendError(res, 400, "Invalid customer selected.");
        }

        // Validate and calculate every invoice item on the server.
        const preparedItems = [];
        let subtotal = 0;
        let taxAmount = 0;

        for (const item of items) {
            const description = String(item.description || "").trim();
            const quantity = Number(item.quantity);
            const unitPrice = Number(item.unit_price);
            const taxRate = Number(item.tax_rate ?? 0);
            const productId = item.product_id || null;

            if (!description || description.length > 255) {
                return sendError(
                    res,
                    400,
                    "Every invoice item needs a valid description."
                );
            }

            if (!validPositiveNumber(quantity)) {
                return sendError(res, 400, "Invalid item quantity.");
            }

            if (!validNonNegativeNumber(unitPrice)) {
                return sendError(res, 400, "Invalid item unit price.");
            }

            if (!validNonNegativeNumber(taxRate) || taxRate > 100) {
                return sendError(res, 400, "Invalid item tax rate.");
            }

            // If linked to a product, verify that it belongs to this business.
            if (productId) {
                const [products] = await pool.execute(
                    `SELECT id
                     FROM products
                     WHERE id = ? AND business_id = ?
                     LIMIT 1`,
                    [productId, businessId]
                );

                if (!products.length) {
                    return sendError(
                        res,
                        400,
                        "One of the selected products is invalid."
                    );
                }
            }

            const lineSubtotal = quantity * unitPrice;
            const lineTax = lineSubtotal * (taxRate / 100);
            const lineTotal = lineSubtotal + lineTax;

            subtotal += lineSubtotal;
            taxAmount += lineTax;

            preparedItems.push({
                productId,
                description,
                quantity,
                unitPrice,
                taxRate,
                lineTotal
            });
        }

        subtotal = Number(subtotal.toFixed(2));
        taxAmount = Number(taxAmount.toFixed(2));

        const discount = Number(Number(discount_amount).toFixed(2));

        if (discount > subtotal + taxAmount) {
            return sendError(
                res,
                400,
                "Discount cannot exceed the invoice total."
            );
        }

        const totalAmount = Number(
            (subtotal + taxAmount - discount).toFixed(2)
        );

        connection = await pool.getConnection();
        await connection.beginTransaction();

        const invoiceNumber = generateInvoiceNumber();

        const [invoiceResult] = await connection.execute(
            `INSERT INTO invoices (
                business_id,
                customer_id,
                invoice_number,
                issue_date,
                due_date,
                status,
                subtotal,
                tax_amount,
                discount_amount,
                total_amount,
                notes
            ) VALUES (?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?, ?)`,
            [
                businessId,
                customer_id,
                invoiceNumber,
                issue_date,
                due_date || null,
                subtotal,
                taxAmount,
                discount,
                totalAmount,
                String(notes).trim() || null
            ]
        );

        for (const item of preparedItems) {
            await connection.execute(
                `INSERT INTO invoice_items (
                    invoice_id,
                    product_id,
                    description,
                    quantity,
                    unit_price,
                    tax_rate,
                    line_total
                ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    invoiceResult.insertId,
                    item.productId,
                    item.description,
                    item.quantity,
                    item.unitPrice,
                    item.taxRate,
                    Number(item.lineTotal.toFixed(2))
                ]
            );
        }

        await connection.commit();

        return res.status(201).json({
            success: true,
            message: "Invoice created successfully.",
            invoice: {
                id: invoiceResult.insertId,
                invoice_number: invoiceNumber,
                subtotal,
                tax_amount: taxAmount,
                discount_amount: discount,
                total_amount: totalAmount,
                status: "DRAFT"
            }
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error("Create invoice error:", error);
        return sendError(res, 500, "Unable to create invoice.");

    } finally {
        if (connection) {
            connection.release();
        }
    }
};

// =====================================
// UPDATE INVOICE STATUS
// =====================================

exports.updateInvoiceStatus = async (req, res) => {
    try {
        const businessId = req.user.businessId;
        const invoiceId = req.params.id;
        const status = String(req.body.status || "").toUpperCase();

        const allowedStatuses = [
            "DRAFT",
            "SENT",
            "PARTIALLY_PAID",
            "PAID",
            "OVERDUE",
            "CANCELLED"
        ];

        if (!allowedStatuses.includes(status)) {
            return sendError(res, 400, "Invalid invoice status.");
        }

        const [result] = await pool.execute(
            `UPDATE invoices
             SET status = ?
             WHERE id = ? AND business_id = ?`,
            [status, invoiceId, businessId]
        );

        if (result.affectedRows === 0) {
            return sendError(res, 404, "Invoice not found.");
        }

        return res.json({
            success: true,
            message: "Invoice status updated successfully."
        });

    } catch (error) {
        console.error("Update invoice status error:", error);
        return sendError(res, 500, "Unable to update invoice status.");
    }
};

// =====================================
// DELETE INVOICE
// =====================================

exports.deleteInvoice = async (req, res) => {
    try {
        const businessId = req.user.businessId;
        const invoiceId = req.params.id;

        const [result] = await pool.execute(
            `DELETE FROM invoices
             WHERE id = ?
             AND business_id = ?
             AND status IN ('DRAFT', 'CANCELLED')`,
            [invoiceId, businessId]
        );

        if (result.affectedRows === 0) {
            return sendError(
                res,
                400,
                "Invoice not found or cannot be deleted in its current status."
            );
        }

        return res.json({
            success: true,
            message: "Invoice deleted successfully."
        });

    } catch (error) {
        console.error("Delete invoice error:", error);
        return sendError(res, 500, "Unable to delete invoice.");
    }
};
