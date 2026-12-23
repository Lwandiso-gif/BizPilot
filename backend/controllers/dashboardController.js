
const { pool } = require("../config/db");

// Get dashboard statistics for the logged-in business
async function getDashboardStats(req, res) {
    try {
        const businessId = req.user.businessId;

        if (!businessId) {
            return res.status(400).json({
                success: false,
                message: "Business information is missing."
            });
        }

        const [rows] = await pool.query(
            `
            SELECT
                (
                    SELECT COUNT(*)
                    FROM customers
                    WHERE business_id = ?
                ) AS totalCustomers,

                (
                    SELECT COUNT(*)
                    FROM invoices
                    WHERE business_id = ?
                    AND status != 'CANCELLED'
                ) AS totalInvoices,

                (
                    SELECT COALESCE(SUM(total_amount), 0)
                    FROM invoices
                    WHERE business_id = ?
                    AND status = 'PAID'
                ) AS totalRevenue,

                (
                    SELECT COALESCE(SUM(amount), 0)
                    FROM expenses
                    WHERE business_id = ?
                ) AS totalExpenses
            `,
            [businessId, businessId, businessId, businessId]
        );

        const stats = rows[0];

        return res.status(200).json({
            success: true,
            stats: {
                totalCustomers: Number(stats.totalCustomers),
                totalInvoices: Number(stats.totalInvoices),
                totalRevenue: Number(stats.totalRevenue),
                totalExpenses: Number(stats.totalExpenses)
            }
        });

    } catch (error) {
        console.error("Dashboard statistics error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to load dashboard statistics."
        });
    }
}

module.exports = {
    getDashboardStats
};

