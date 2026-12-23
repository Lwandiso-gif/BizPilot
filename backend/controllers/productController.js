
const { pool } = require("../config/db");

// Validate product ID
function validId(id) {
    return /^\d+$/.test(String(id)) && Number(id) > 0;
}

// Validate product information
function validateProduct(data) {
    const errors = [];

    const name = String(data.name || "").trim();
    const description = data.description
        ? String(data.description).trim()
        : null;
    const sku = data.sku ? String(data.sku).trim() : null;
    const itemType = data.item_type || "PRODUCT";

    const sellingPrice = Number(data.selling_price);
    const costPrice = Number(data.cost_price);
    const stockQuantity = Number(data.stock_quantity ?? 0);
    const lowStockThreshold = Number(data.low_stock_threshold ?? 5);

    if (!name || name.length > 180) {
        errors.push("Product name is required and must not exceed 180 characters.");
    }

    if (!["PRODUCT", "SERVICE"].includes(itemType)) {
        errors.push("Invalid item type.");
    }

    if (
        !Number.isFinite(sellingPrice) ||
        sellingPrice < 0 ||
        sellingPrice > 9999999999999.99
    ) {
        errors.push("Enter a valid selling price.");
    }

    if (
        !Number.isFinite(costPrice) ||
        costPrice < 0 ||
        costPrice > 9999999999999.99
    ) {
        errors.push("Enter a valid cost price.");
    }

    if (
        !Number.isInteger(stockQuantity) ||
        stockQuantity < 0
    ) {
        errors.push("Stock quantity must be a non-negative whole number.");
    }

    if (
        !Number.isInteger(lowStockThreshold) ||
        lowStockThreshold < 0
    ) {
        errors.push("Low-stock threshold must be a non-negative whole number.");
    }

    if (sku && sku.length > 100) {
        errors.push("SKU must not exceed 100 characters.");
    }

    return {
        errors,
        values: {
            name,
            description,
            sku,
            itemType,
            sellingPrice,
            costPrice,
            stockQuantity,
            lowStockThreshold
        }
    };
}

// GET /api/products
async function getProducts(req, res) {
    try {
        const businessId = req.user.businessId;

        const search = String(req.query.search || "").trim();
        const itemType = String(req.query.type || "").toUpperCase();
        const status = String(req.query.status || "").toLowerCase();

        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(
            100,
            Math.max(1, parseInt(req.query.limit, 10) || 10)
        );

        const offset = (page - 1) * limit;

        const conditions = ["business_id = ?"];
        const params = [businessId];

        if (search) {
            conditions.push("(name LIKE ? OR sku LIKE ? OR description LIKE ?)");
            const searchValue = `%${search}%`;
            params.push(searchValue, searchValue, searchValue);
        }

        if (["PRODUCT", "SERVICE"].includes(itemType)) {
            conditions.push("item_type = ?");
            params.push(itemType);
        }

        if (status === "active") {
            conditions.push("is_active = 1");
        } else if (status === "inactive") {
            conditions.push("is_active = 0");
        }

        const whereClause = conditions.join(" AND ");

        const [products] = await pool.query(
            `SELECT
                id,
                name,
                description,
                sku,
                item_type,
                selling_price,
                cost_price,
                stock_quantity,
                low_stock_threshold,
                is_active,
                created_at,
                updated_at
             FROM products
             WHERE ${whereClause}
             ORDER BY created_at DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        const [[countResult]] = await pool.query(
            `SELECT COUNT(*) AS total
             FROM products
             WHERE ${whereClause}`,
            params
        );

        const total = Number(countResult.total);

        return res.json({
            success: true,
            data: products,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        console.error("Get products error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve products."
        });
    }
}

// GET /api/products/:id
async function getProductById(req, res) {
    try {
        const businessId = req.user.businessId;
        const productId = req.params.id;

        if (!validId(productId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        const [products] = await pool.query(
            `SELECT *
             FROM products
             WHERE id = ? AND business_id = ?
             LIMIT 1`,
            [productId, businessId]
        );

        if (products.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        return res.json({
            success: true,
            data: products[0]
        });

    } catch (error) {
        console.error("Get product error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve product."
        });
    }
}

// POST /api/products
async function createProduct(req, res) {
    try {
        const businessId = req.user.businessId;
        const { errors, values } = validateProduct(req.body);

        if (errors.length > 0) {
            return res.status(400).json({
                success: false,
                message: errors[0],
                errors
            });
        }

        if (values.sku) {
            const [existing] = await pool.query(
                `SELECT id
                 FROM products
                 WHERE business_id = ? AND sku = ?
                 LIMIT 1`,
                [businessId, values.sku]
            );

            if (existing.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: "A product with this SKU already exists."
                });
            }
        }

        const [result] = await pool.query(
            `INSERT INTO products (
                business_id,
                name,
                description,
                sku,
                item_type,
                selling_price,
                cost_price,
                stock_quantity,
                low_stock_threshold
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                businessId,
                values.name,
                values.description,
                values.sku,
                values.itemType,
                values.sellingPrice,
                values.costPrice,
                values.stockQuantity,
                values.lowStockThreshold
            ]
        );

        return res.status(201).json({
            success: true,
            message: "Product created successfully.",
            data: {
                id: result.insertId
            }
        });

    } catch (error) {
        console.error("Create product error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to create product."
        });
    }
}

// PUT /api/products/:id
async function updateProduct(req, res) {
    try {
        const businessId = req.user.businessId;
        const productId = req.params.id;

        if (!validId(productId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        const { errors, values } = validateProduct(req.body);

        if (errors.length > 0) {
            return res.status(400).json({
                success: false,
                message: errors[0],
                errors
            });
        }

        const [existing] = await pool.query(
            `SELECT id
             FROM products
             WHERE id = ? AND business_id = ?
             LIMIT 1`,
            [productId, businessId]
        );

        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        if (values.sku) {
            const [duplicate] = await pool.query(
                `SELECT id
                 FROM products
                 WHERE business_id = ?
                   AND sku = ?
                   AND id <> ?
                 LIMIT 1`,
                [businessId, values.sku, productId]
            );

            if (duplicate.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: "Another product already uses this SKU."
                });
            }
        }

        await pool.query(
            `UPDATE products
             SET
                name = ?,
                description = ?,
                sku = ?,
                item_type = ?,
                selling_price = ?,
                cost_price = ?,
                stock_quantity = ?,
                low_stock_threshold = ?
             WHERE id = ? AND business_id = ?`,
            [
                values.name,
                values.description,
                values.sku,
                values.itemType,
                values.sellingPrice,
                values.costPrice,
                values.stockQuantity,
                values.lowStockThreshold,
                productId,
                businessId
            ]
        );

        return res.json({
            success: true,
            message: "Product updated successfully."
        });

    } catch (error) {
        console.error("Update product error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update product."
        });
    }
}

// DELETE /api/products/:id
async function deleteProduct(req, res) {
    try {
        const businessId = req.user.businessId;
        const productId = req.params.id;

        if (!validId(productId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        const [result] = await pool.query(
            `DELETE FROM products
             WHERE id = ? AND business_id = ?`,
            [productId, businessId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Product not found."
            });
        }

        return res.json({
            success: true,
            message: "Product deleted successfully."
        });

    } catch (error) {
        console.error("Delete product error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to delete product."
        });
    }
}

// PATCH /api/products/:id/status
async function updateProductStatus(req, res) {
    try {
        const businessId = req.user.businessId;
        const productId = req.params.id;
        const isActive = req.body.is_active;

        if (!validId(productId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID."
            });
        }

        if (typeof isActive !== "boolean") {
            return res.status(400).json({
                success: false,
                message: "is_active must be true or false."
            });
        }

        const [result] = await pool.query(
            `UPDATE products
             SET is_active = ?
             WHERE id = ? AND business_id = ?`,
            [isActive ? 1 : 0, productId, businessId]
        );

        if (result.affectedRows === 0) {
            const [existing] = await pool.query(
                `SELECT id
                 FROM products
                 WHERE id = ? AND business_id = ?
                 LIMIT 1`,
                [productId, businessId]
            );

            if (existing.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Product not found."
                });
            }
        }

        return res.json({
            success: true,
            message: "Product status updated successfully."
        });

    } catch (error) {
        console.error("Update product status error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to update product status."
        });
    }
}

module.exports = {
    getProducts,
    getProductById,
    createProduct,
    updateProduct,
    deleteProduct,
    updateProductStatus
};
