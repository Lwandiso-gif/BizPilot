
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { pool } = require("../config/db");

// Generate authentication token
function generateToken(user, business) {
    return jwt.sign(
        {
            userId: user.id,
            email: user.email,
            businessId: business.id,
            businessName: business.business_name,
            role: business.role
        },
        process.env.JWT_SECRET,
        {
            expiresIn: "24h"
        }
    );
}

// Register a new user and business
async function register(req, res) {
    const connection = await pool.getConnection();

    try {
        const {
            fullName,
            email,
            password,
            phone,
            businessName
        } = req.body;

        if (!fullName || !email || !password || !businessName) {
            return res.status(400).json({
                success: false,
                message: "Full name, email, password and business name are required."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 8 characters."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [existingUsers] = await connection.query(
            "SELECT id FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (existingUsers.length > 0) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        await connection.beginTransaction();

        const [userResult] = await connection.query(
            `INSERT INTO users
            (full_name, email, password_hash, phone)
            VALUES (?, ?, ?, ?)`,
            [
                fullName.trim(),
                normalizedEmail,
                passwordHash,
                phone ? phone.trim() : null
            ]
        );

        const [businessResult] = await connection.query(
            `INSERT INTO businesses
            (business_name, email, phone, country, currency)
            VALUES (?, ?, ?, 'South Africa', 'ZAR')`,
            [
                businessName.trim(),
                normalizedEmail,
                phone ? phone.trim() : null
            ]
        );

        await connection.query(
            `INSERT INTO business_users
            (business_id, user_id, role)
            VALUES (?, ?, 'OWNER')`,
            [
                businessResult.insertId,
                userResult.insertId
            ]
        );

        await connection.commit();

        const user = {
            id: userResult.insertId,
            full_name: fullName.trim(),
            email: normalizedEmail
        };

        const business = {
            id: businessResult.insertId,
            business_name: businessName.trim(),
            role: "OWNER"
        };

        const token = generateToken(user, business);

        return res.status(201).json({
            success: true,
            message: "Your BizPilot account has been created successfully.",
            token,
            user,
            business
        });

    } catch (error) {
        await connection.rollback();

        console.error("Registration error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to create your account."
        });

    } finally {
        connection.release();
    }
}

// Log in an existing user
async function login(req, res) {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [users] = await pool.query(
            `SELECT
                u.id,
                u.full_name,
                u.email,
                u.password_hash,
                u.is_active,
                b.id AS business_id,
                b.business_name,
                bu.role
            FROM users u
            INNER JOIN business_users bu ON bu.user_id = u.id
            INNER JOIN businesses b ON b.id = bu.business_id
            WHERE u.email = ?
            ORDER BY bu.joined_at ASC
            LIMIT 1`,
            [normalizedEmail]
        );

        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const user = users[0];

        if (!user.is_active) {
            return res.status(403).json({
                success: false,
                message: "This account has been deactivated."
            });
        }

        const passwordMatches = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const business = {
            id: user.business_id,
            business_name: user.business_name,
            role: user.role
        };

        const token = generateToken(user, business);

        return res.status(200).json({
            success: true,
            message: "Login successful.",
            token,
            user: {
                id: user.id,
                full_name: user.full_name,
                email: user.email
            },
            business
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to log in."
        });
    }
}

module.exports = {
    register,
    login
};
