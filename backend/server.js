const path = require("path");
const { exec } = require("child_process");
require("dotenv").config({
    path: path.join(__dirname, ".env")
});

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const { pool, testConnection } = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const customerRoutes = require("./routes/customerRoutes");
const productRoutes = require("./routes/productRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const invoiceRoutes = require("./routes/invoiceRoutes");


const app = express();
const PORT = process.env.PORT || 5000;

// Security middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));
const frontendPath = path.join(__dirname, "..", "frontend");

app.use(express.static(frontendPath));
app.use("/app", express.static(frontendPath));
// API rate limiting
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many requests. Please try again later."
    }
});

app.use("/api", apiLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/products", productRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/invoices", invoiceRoutes);

// Homepage
app.get("/", (req, res) => {
    res.sendFile(path.join(frontendPath, "index.html"));
});
// Health check - verifies the database too
app.get("/api/health", async (req, res) => {
    try {
        await pool.query("SELECT 1");

        res.json({
            success: true,
            status: "healthy",
            database: "connected",
            message: "BizPilot backend is healthy"
        });
    } catch (error) {
        res.status(503).json({
            success: false,
            status: "unhealthy",
            database: "disconnected",
            message: "Database connection failed"
        });
    }
});

// Handle unknown routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "API route not found"
    });
});

// General error handler
app.use((error, req, res, next) => {
    console.error("Server error:", error);

    res.status(500).json({
        success: false,
        message: "An internal server error occurred"
    });
});

// Start server only when MySQL is available
async function startServer() {
    try {
        const connected = await testConnection();

        if (!connected) {
            console.error("Server startup cancelled: MySQL is unavailable.");
            process.exit(1);
        }

        app.listen(PORT, () => {
    console.log(`BizPilot backend running on port ${PORT}`);
    console.log(`Website: http://localhost:${PORT}`);
    console.log(`Health: http://localhost:${PORT}/api/health`);

    // Automatically open BizPilot in the default browser
    if (process.env.NODE_ENV !== "production") {
        exec(`start "" "http://localhost:${PORT}"`);
    }
});

    } catch (error) {
        console.error("Startup error:", error.message);
        process.exit(1);
    }
}

startServer();