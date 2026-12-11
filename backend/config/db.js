
const path = require("path");
require("dotenv").config({
    path: path.join(__dirname, "..", ".env")
});

const mysql = require("mysql2/promise");

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,

    enableKeepAlive: true,

    // MySQL 8 authentication compatibility
    ssl: undefined,
    authPlugins: {},
    enableCleartextPlugin: false,
    allowPublicKeyRetrieval: true
});

const testConnection = async () => {
    let connection;

    try {
        connection = await pool.getConnection();

        const [rows] = await connection.query(
            "SELECT DATABASE() AS databaseName, VERSION() AS version"
        );

        console.log("MySQL connected successfully!");
        console.log("Database:", rows[0].databaseName);
        console.log("MySQL version:", rows[0].version);

        return true;

    } catch (error) {
        console.error("MySQL connection failed:", error.message);
        return false;

    } finally {
        if (connection) {
            connection.release();
        }
    }
};

module.exports = {
    pool,
    testConnection
};
 