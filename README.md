# BizPilot — Business Management Platform

BizPilot is a web-based business management platform designed to help small businesses, entrepreneurs and growing companies manage their daily operations from one centralized system.

The project is being developed as a full-stack application using HTML, CSS, JavaScript, Node.js, Express and MySQL.

## Project Status

**Currently in development.**

The initial backend, database connection, authentication API and frontend authentication pages have been implemented. Dashboard development and business management modules are ongoing.

## Technology Stack

| Technology | Purpose |
|---|---|
| HTML5 | Application structure |
| CSS3 | Responsive user interface |
| JavaScript | Frontend functionality |
| Node.js | Backend runtime |
| Express.js | REST API |
| MySQL 8.0 | Relational database |
| JWT | Authentication |
| bcrypt | Password hashing |
| Helmet | HTTP security headers |
| CORS | Cross-origin resource sharing |

## Current Features

- User registration
- User login
- Password hashing with bcrypt
- JWT-based authentication
- Protected authentication endpoint
- Business account creation
- Business ownership and role assignment
- MySQL database integration
- Responsive frontend foundation
- Initial business dashboard interface

## Planned Features

- Business dashboard with live statistics
- Customer management
- Product and service management
- Sales tracking
- Invoice generation
- Expense management
- Business reports and analytics
- Employee management
- Business settings
- Multi-business account support

## Project Structure

```text
BizPilot/
│
├── backend/
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   └── authController.js
│   ├── middleware/
│   │   └── authMiddleware.js
│   ├── routes/
│   │   └── authRoutes.js
│   ├── services/
│   ├── utils/
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   └── server.js
│
├── database/
│   └── schema.sql
│
├── frontend/
│   ├── assets/
│   │   ├── css/
│   │   ├── js/
│   │   └── images/
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   └── dashboard.html
│
└── README.md
```

## Requirements

Before installing BizPilot, make sure you have:

- Node.js
- npm
- MySQL Server 8.0 or later
- Visual Studio Code
- Git

## Installation and Setup

### 1. Clone the repository

```bash
git clone https://github.com/YOUR-GITHUB-USERNAME/BizPilot.git
```

### 2. Open the project

```bash
cd BizPilot/backend
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env` file inside the `backend` directory.

Use the following structure:

```env
PORT=5000

DB_HOST=localhost
DB_PORT=3306
DB_USER=your_mysql_username
DB_PASSWORD=your_mysql_password
DB_NAME=bizpilot_db

JWT_SECRET=your_long_random_secret
```

Never commit your actual `.env` file or database credentials to GitHub.

### 5. Create the database

Create a MySQL database named:

```sql
CREATE DATABASE bizpilot_db;
```

Import the database structure from `database/schema.sql` using MySQL Workbench or your preferred MySQL client.

### 6. Start the backend

From the `backend` directory, run:

```bash
npm run dev
```

The backend should run at:

```text
http://localhost:5000
```

### 7. Open BizPilot

Visit:

```text
http://localhost:5000/app/
```

You can also access the authentication pages directly:

```text
http://localhost:5000/app/login.html
http://localhost:5000/app/register.html
```

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | API welcome message |
| GET | `/api/health` | Backend and database health check |
| POST | `/api/auth/register` | Register a business account |
| POST | `/api/auth/login` | Authenticate a user |
| GET | `/api/auth/me` | Retrieve authenticated user details |

The `/api/auth/me` endpoint requires a valid JWT bearer token.

## Database

BizPilot uses MySQL to store business and application data.

Initial database tables include:

- users
- businesses
- business_users
- customers
- products
- invoices
- invoice_items
- expenses

The database design supports relationships between users and the businesses they manage.

## Security

Security measures implemented in the initial backend include:

- Password hashing using bcrypt
- JWT authentication
- Protected API routes
- Helmet security middleware
- API rate limiting
- Environment-based configuration

Additional security improvements will be introduced as the application develops.

## Developer

**Lwandiso Nyalunga**

Diploma in Computer Science

GitHub: [Lwandiso-gif](https://github.com/Lwandiso-gif)

## Project Purpose

BizPilot is a portfolio project focused on demonstrating practical full-stack software development, REST API design, relational database integration, authentication, application architecture and responsive frontend development.

---

**BizPilot — Business management made simpler.**
