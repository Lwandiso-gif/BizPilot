
const { pool } = require("../config/db");

const CUSTOMER_TYPES = ["INDIVIDUAL", "COMPANY"];

function validateCustomer(data) {
    const fullName = typeof data.full_name === "string"
        ? data.full_name.trim()
        : "";

    const customerType = data.customer_type || "INDIVIDUAL";
    const email = typeof data.email === "string"
        ? data.email.trim().toLowerCase()
        : "";
    const phone = typeof data.phone === "string"
        ? data.phone.trim()
        : "";
    const taxNumber = typeof data.tax_number === "string"
        ? data.tax_number.trim()
        : "";
    const address = typeof data.address === "string"
        ? data.address.trim()
        : "";
    const city = typeof data.city === "string"
        ? data.city.trim()
        : "";

    if (!fullName) {
        return { error: "Customer name is required." };
    }

    if (fullName.length > 180) {
        return { error: "Customer name cannot exceed 180 characters." };
    }

    if (!CUSTOMER_TYPES.includes(customerType)) {
        return { error: "Customer type must be INDIVIDUAL or COMPANY." };
    }

    if (email && (
        email.length > 255 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    )) {
        return { error: "Please provide a valid email address." };
    }

    if (phone.length > 30) {
        return { error: "Phone number cannot exceed 30 characters." };
    }

    if (taxNumber.length > 100) {
        return { error: "Tax number cannot exceed 100 characters." };
    }

    if (city.length > 100) {
        return { error: "City cannot exceed 100 characters." };
    }

    return {
        value: {
            customer_type: customerType,
            full_name: fullName,
            email: email || null,
            phone: phone || null,
            tax_number: taxNumber || null,
            address: address || null,
            city: city || null
        }
    };
}

function validId(id) {
    return /^\d+$/.test(String(id)) && Number(id) > 0;
}

// GET /api/customers
async function getCustomers(req, res) {
    try {
        const businessId = req.user.businessId;

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(
            50,
            Math.max(1, parseInt(req.query.limit, 10) || 10)
        );
        const offset = (page - 1) * limit;

        const search = typeof req.query.search === "string"
            ? req.query.search.trim()
            : "";

        const customerType = req.query.type || "";

        if (
            customerType &&
            !CUSTOMER_TYPES.includes(customerType)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer type filter."
            });
        }

        let conditions = "business_id = ?";
        const params = [businessId];

        if (search) {
            conditions += ` AND (
                full_name LIKE ? OR
                email LIKE ? OR
                phone LIKE ? OR
                city LIKE ?
            )`;

            const searchValue = `%${search}%`;
            params.push(
                searchValue,
                searchValue,
                searchValue,
                searchValue
            );
        }

        if (customerType) {
            conditions += " AND customer_type = ?";
            params.push(customerType);
        }

        const [countRows] = await pool.query(
            `SELECT COUNT(*) AS total
             FROM customers
             WHERE ${conditions}`,
            params
        );

        const [customers] = await pool.query(
            `SELECT
                id,
                customer_type,
                full_name,
                email,
                phone,
                tax_number,
                address,
                city,
                created_at,
                updated_at
             FROM customers
             WHERE ${conditions}
             ORDER BY created_at DESC, id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        const total = Number(countRows[0].total);

        return res.status(200).json({
            success: true,
            customers,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        console.error("Get customers error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve customers."
        });
    }
}

// GET /api/customers/:id
async function getCustomerById(req, res) {
    try {
        if (!validId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer ID."
            });
        }

        const [customers] = await pool.query(
            `SELECT *
             FROM customers
             WHERE id = ? AND business_id = ?
             LIMIT 1`,
            [req.params.id, req.user.businessId]
        );

        if (customers.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Customer not found."
            });
        }

        return res.status(200).json({
            success: true,
            customer: customers[0]
        });

    } catch (error) {
        console.error("Get customer error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve this customer."
        });
    }
}

// POST /api/customers
async function createCustomer(req, res) {
    try {
        const validation = validateCustomer(req.body);

        if (validation.error) {
            return res.status(400).json({
                success: false,
                message: validation.error
            });
        }

        const customer = validation.value;

        const [result] = await pool.query(
            `INSERT INTO customers (
                business_id,
                customer_type,
                full_name,
                email,
                phone,
                tax_number,
                address,
                city
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                req.user.businessId,
                customer.customer_type,
                customer.full_name,
                customer.email,
                customer.phone,
                customer.tax_number,
                customer.address,
                customer.city
            ]
        );

        const [rows] = await pool.query(
            `SELECT *
             FROM customers
             WHERE id = ? AND business_id = ?`,
            [result.insertId, req.user.businessId]
        );

        return res.status(201).json({
            success: true,
            message: "Customer created successfully.",
            customer: rows[0]
        });

    } catch (error) {
        console.error("Create customer error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to create customer."
        });
    }
}

// PUT /api/customers/:id
async function updateCustomer(req, res) {
    try {
        if (!validId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer ID."
            });
        }

        const validation = validateCustomer(req.body);

        if (validation.error) {
            return res.status(400).json({
                success: false,
                message: validation.error
            });
        }

        const customer = validation.value;

        const [result] = await pool.query(
            `UPDATE customers
             SET
                customer_type = ?,
                full_name = ?,
                email = ?,
                phone = ?,
                tax_number = ?,
                address = ?,
                city = ?
             WHERE id = ? AND business_id = ?`,
            [
                customer.customer_type,
                customer.full_name,
                customer.email,
                customer.phone,
                customer.tax_number,
                customer.address,
                customer.city,
                req.params.id,
                req.user.businessId
            ]
        );

        if (result.affectedRows === 0) {
            const [existing] = await pool.query(
                `SELECT id FROM customers
                 WHERE id = ? AND business_id = ?`,
                [req.params.id, req.user.businessId]
            );

            if (existing.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Customer not found."
                });
            }
        }

        const [rows] = await pool.query(
            `SELECT *
             FROM customers
             WHERE id = ? AND business_id = ?`,
            [req.params.id, req.user.businessId]
        );

        return res.status(200).json({
            success: true,
            message: "Customer updated successfully.",
            customer: rows[0]
        });

    } catch (error) {
        console.error("Update customer error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update customer."
        });
    }
}

// DELETE /api/customers/:id
async function deleteCustomer(req, res) {
    try {
        if (!validId(req.params.id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer ID."
            });
        }

        const [result] = await pool.query(
            `DELETE FROM customers
             WHERE id = ? AND business_id = ?`,
            [req.params.id, req.user.businessId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Customer not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Customer deleted successfully."
        });

    } catch (error) {
        console.error("Delete customer error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to delete customer."
        });
    }
}

module.exports = {
    getCustomers,
    getCustomerById,
    createCustomer,
    updateCustomer,
    deleteCustomer
};
