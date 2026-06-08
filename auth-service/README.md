# Auth Service

A comprehensive authentication and authorization service built with **Fastify**, **JWT**, **Redis**, and **PostgreSQL**. Provides secure user authentication, token management, and password recovery workflows.

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Installation & Setup](#installation--setup)
- [Environment Variables](#environment-variables)
- [Running the Service](#running-the-service)
- [API Endpoints](#api-endpoints)
- [Authentication](#authentication)
- [Request & Response Examples](#request--response-examples)
- [Database Schema](#database-schema)
- [Token Management](#token-management)
- [Error Handling](#error-handling)
- [Development](#development)
- [Integration Guide](#integration-guide)
- [Troubleshooting](#troubleshooting)

## Overview

The Auth Service is a microservice designed to:
- **Register new users** with email validation and role assignment
- **Authenticate users** with email and password
- **Issue access tokens** (JWT) for API access
- **Manage refresh tokens** in Redis for token rotation
- **Handle password recovery** via email OTP verification
- **Track login history** with last login timestamps
- **Provide user profiles** with role information
- **Secure endpoints** with JWT-based authentication

This service uses industry-standard security practices including password hashing (bcrypt), secure token storage, rate limiting, and HTTP-only cookies.

## Features

✅ **User Registration** - Create accounts with email, password, name, and role  
✅ **Secure Login** - Email/password authentication with token generation  
✅ **JWT Access Tokens** - Short-lived tokens for API access  
✅ **Refresh Token Rotation** - Long-lived tokens stored securely in Redis  
✅ **Password Recovery** - Email-based OTP verification and reset flow  
✅ **Password Change** - Authenticated users can update their password securely  
✅ **Profile Endpoint** - Retrieve authenticated user information  
✅ **Rate Limiting** - Protection against brute-force attacks  
✅ **Type Safety** - TypeBox schemas with OpenAPI documentation  
✅ **Login Tracking** - Records last login time for each user  

## Prerequisites

Before setting up the auth-service, ensure you have:

- **Node.js** >= 18.0.0
- **npm** or **yarn**
- **PostgreSQL** >= 12.0 (database)
- **Redis** >= 6.0 (for token storage)
- **Email service** (SMTP) for password reset emails
- Basic understanding of JWT and OAuth flows

## Installation & Setup

### 1. Install Dependencies

```bash
cd auth-service
npm install
```

### 2. Configure PostgreSQL Database

Ensure your PostgreSQL database is running and create the required tables:

```sql
-- Create roles table
CREATE TABLE IF NOT EXISTS roles (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) UNIQUE NOT NULL,
  description VARCHAR(500),
);

-- Create users table
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  role_id INTEGER NOT NULL REFERENCES roles(id),
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  last_login_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create view for users with role info
CREATE OR REPLACE VIEW user_with_role AS
SELECT 
  u.id,
  u.role_id,
  r.name as role_name,
  u.name,
  u.email,
  u.password_hash,
  u.last_login_at,
  u.created_at,
  u.updated_at
FROM users u
JOIN roles r ON u.role_id = r.id;

-- Create indexes
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role_id ON users(role_id);
CREATE INDEX idx_users_created_at ON users(created_at DESC);

-- Insert default roles (optional)
INSERT INTO roles (name, description) VALUES
  ('admin', 'Administrator with full access'),
  ('user', 'Regular user access'),
  ('moderator', 'Moderator access')
ON CONFLICT DO NOTHING;
```

### 3. Configure Redis

Ensure Redis is running:

```bash
# Start Redis locally (if not running as a service)
redis-server
```

### 4. Set Environment Variables

Create a `.env` file in the `auth-service` directory:

```bash
# Server Configuration
PORT=3000
NODE_ENV=development

# Database
DATABASE_URL=postgresql://user:password@localhost:5432/your_database
REDIS_URL=redis://localhost:6379

# JWT Configuration
JWT_SECRET=your_super_secret_jwt_key_min_32_chars

# Token TTL (in seconds)
ACCESS_TOKEN_TTL=900           # 15 minutes
REFRESH_TOKEN_TTL=2592000      # 30 days

# Password Reset TTL
RESET_CODE_TTL=900             # 15 minutes
RESET_TOKEN_TTL=900            # 15 minutes

# Email Configuration (for password reset)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASSWORD=your_app_password
SMTP_FROM=noreply@yourapp.com
```

## Environment Variables

| Variable | Type | Default | Required | Description |
|----------|------|---------|----------|-------------|
| `PORT` | number | 3000 | ❌ | Server port |
| `NODE_ENV` | string | development | ❌ | Environment mode |
| `DATABASE_URL` | string | N/A | ✅ | PostgreSQL connection string |
| `REDIS_URL` | string | N/A | ✅ | Redis server URL |
| `JWT_SECRET` | string | N/A | ✅ | Secret for signing JWT tokens (min 32 chars) |
| `ACCESS_TOKEN_TTL` | number | 900 | ❌ | Access token lifetime in seconds |
| `REFRESH_TOKEN_TTL` | number | 2592000 | ❌ | Refresh token lifetime in seconds |
| `RESET_CODE_TTL` | number | 900 | ❌ | OTP reset code lifetime in seconds |
| `RESET_TOKEN_TTL` | number | 900 | ❌ | Reset token lifetime in seconds |
| `SMTP_HOST` | string | N/A | ✅ | SMTP server hostname |
| `SMTP_PORT` | number | 587 | ✅ | SMTP server port |
| `SMTP_USER` | string | N/A | ✅ | SMTP username/email |
| `SMTP_PASSWORD` | string | N/A | ✅ | SMTP password/app password |
| `SMTP_FROM` | string | N/A | ✅ | Sender email address |

## Running the Service

### Development Mode (with auto-reload)

```bash
npm run dev
```

The service will start on `http://localhost:3000` by default with hot-reload enabled.

### Production Mode

```bash
npm run build
npm start
```

### Verify Service is Running

```bash
# Health check
curl http://localhost:3000/api/health

# View API documentation
# Navigate to http://localhost:3000/api/docs
```

## API Endpoints

### Endpoint Summary Table

| Method | Endpoint | Purpose | Auth Required | Rate Limit |
|--------|----------|---------|---------------|-----------|
| **POST** | `/api/auth/register` | Register new user | ❌ No | 5/min |
| **POST** | `/api/auth/login` | User login | ❌ No | 5/10min |
| **POST** | `/api/auth/refresh` | Refresh access token | ❌ No | Standard |
| **POST** | `/api/auth/logout` | Logout user | ❌ No | Standard |
| **GET** | `/api/auth/profile` | Get user profile | ✅ Yes | Standard |
| **POST** | `/api/auth/forgot-password` | Request password reset | ❌ No | 5/hour |
| **POST** | `/api/auth/verify-reset-code` | Verify reset code | ❌ No | Standard |
| **POST** | `/api/auth/reset-password` | Complete password reset | ❌ No | Standard |
| **POST** | `/api/auth/change-password/:id` | Change authenticated user's password | ✅ Yes | Standard |
| **GET** | `/api/admin/users` | List users (paginated) | ✅ Admin | Standard |
| **PATCH** | `/api/admin/users/:id/role` | Assign a user's role (`visitor`\|`ranger`) | ✅ Admin | Standard |
| **GET** | `/api/health` | Health check | ❌ No | Standard |

---

#### Admin: List Users

**GET** `/api/admin/users?page=1&limit=20`

Lists users, paginated. **Admin role only** (`403` otherwise). `limit` is capped at 100.

**Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "users": [
      {
        "id": 5,
        "name": "Budi",
        "email": "budi@example.com",
        "role": { "id": 2, "name": "ranger" },
        "createdAt": "2026-01-02T03:04:05.000Z",
        "updatedAt": "2026-02-02T03:04:05.000Z"
      }
    ],
    "pagination": { "page": 1, "limit": 20, "total": 23, "totalPages": 2 }
  }
}
```

#### Admin: Assign Role

**PATCH** `/api/admin/users/:id/role`

Sets a user's role. **Admin role only.** `admin` is **not** assignable (privilege-escalation guard), and an admin **cannot change their own role**.

**Request Body:**

```json
{ "role": "ranger" }
```

**Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 7,
      "name": "Citra",
      "email": "citra@example.com",
      "role": { "id": 2, "name": "ranger" },
      "createdAt": "2026-01-02T03:04:05.000Z",
      "updatedAt": "2026-02-02T03:04:05.000Z"
    }
  }
}
```

**Errors:**
- `400` invalid role / changing your own role
- `401` no/invalid token · `403` not an admin · `404` target user not found

---

#### Change Password

**POST** `/api/auth/change-password/:id`

Change an authenticated user's password. The request must include a valid bearer access token and the `:id` path parameter must match the JWT `sub`.

**Request Body:**

```json
{
  "newPassword": "yourNewSecurePassword123"
}
```

**Response (200 OK):**

```json
{
  "success": true,
  "data": {}
}
```

**Errors:**
- `401 Unauthorized` when no valid token is provided
- `403 Forbidden` when the token user id does not match the path `:id`
- `400 Bad Request` when `newPassword` fails validation

---

## Authentication

### JWT Access Token

The service uses **JWT (JSON Web Tokens)** for API authentication. Access tokens are short-lived and returned in responses.

**Token Structure:**

```json
{
  "sub": "123",           // User ID
  "email": "user@example.com",
  "role": "user",
  "iat": 1234567890,      // Issued at
  "exp": 1234568790       // Expires in (default 15 minutes)
}
```

**Usage in API Requests:**

```bash
curl -H "Authorization: Bearer <access_token>" \
  http://localhost:3000/api/auth/profile
```

### Refresh Token

Refresh tokens are **long-lived** (30 days by default) and stored in:
1. **HttpOnly Cookie** (`refresh_token`) - for web browsers
2. **Redis Cache** - for server-side validation

The refresh token is used to obtain new access tokens without requiring the user to log in again.

---

## Request & Response Examples

### Example 1: Register a New User

**Request:**

```bash
curl -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "email": "john@example.com",
    "password": "securePassword123"
  }'
```

> **`roleId` is optional and restricted.** Self-registration only creates
> non-privileged (`visitor`) accounts: omit `roleId` to default to visitor, or
> pass the visitor role's id. A privileged role id (`ranger`/`admin`) is
> rejected with `403`. Privileged roles are granted by an admin via
> `PATCH /api/admin/users/:id/role`.

**Response (201 Created):**

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "name": "John Doe",
      "email": "john@example.com",
      "role": {
        "id": 1,
        "name": "visitor"
      }
    }
  }
}
```

**Validation Errors (400 Bad Request):**

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Email is already registered"
}
```

---

### Example 2: Login

**Request:**

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com",
    "password": "securePassword123"
  }'
```

**Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "28bba7d4beda59f9e28a8f8045...",
    "user": {
      "id": 1,
      "name": "John Doe",
      "email": "john@example.com",
      "role": {
        "id": 2,
        "name": "user"
      }
    }
  }
}
```

**Note:** `refreshToken` should be set as an HttpOnly cookie in the headers.

---

### Example 3: Get User Profile (Authenticated)

**Request:**

```bash
curl -X GET http://localhost:3000/api/auth/profile \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
```

**Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "John Doe",
    "email": "john@example.com",
    "role": "user",
    "lastLoginAt": "2025-03-15T10:30:45.123Z",
    "createdAt": "2025-03-10T08:15:30.000Z",
    "updatedAt": "2025-03-15T10:30:45.123Z"
  }
}
```

---

### Example: Change Password

**Request:**

```bash
curl -X POST http://localhost:3000/api/auth/change-password/1 \
  -H "Authorization: Bearer <access_token>" \
  -H "Content-Type: application/json" \
  -d '{
    "newPassword": "MyNewSecurePassword123"
  }'
```

**Response (200 OK):**

```json
{
  "success": true,
  "data": {}
}
```

---

### Example 4: Refresh Access Token

**Request:**

```bash
curl -X POST http://localhost:3000/api/auth/refresh \
  -H "Cookie: refresh_token=<refresh_token_value>"
```

**Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "28bba7d4beda59f9e28a8f8045..."
  }
}
```

---

### Example 5: Logout

**Request:**

```bash
curl -X POST http://localhost:3000/api/auth/logout \
  -H "Cookie: refresh_token=<refresh_token_value>"
```

**Response (200 OK):**

```json
{
  "success": true,
  "data": {}
}
```

---

### Example 6: Forgot Password (Request Reset Code)

**Request:**

```bash
curl -X POST http://localhost:3000/api/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com"
  }'
```

**Response (200 OK):**

```json
{
  "success": true,
  "data": {}
}
```

**Flow:**
1. Service generates a 6-digit OTP code
2. Code is sent to user's email via SMTP
3. Code is stored in Redis for 15 minutes (configurable)

---

### Example 7: Verify Reset Code

**Request:**

```bash
curl -X POST http://localhost:3000/api/auth/verify-reset-code \
  -H "Content-Type: application/json" \
  -d '{
    "email": "john@example.com",
    "code": "123456"
  }'
```

**Response (200 OK):**

```json
{
  "success": true,
  "data": {
    "resetToken": "reset_token_xyz..."
  }
}
```

---

### Example 8: Reset Password

**Request:**

```bash
curl -X POST http://localhost:3000/api/auth/reset-password \
  -H "Content-Type: application/json" \
  -d '{
    "resetToken": "reset_token_xyz...",
    "newPassword": "newSecurePassword456"
  }'
```

**Response (200 OK):**

```json
{
  "success": true,
  "data": {}
}
```

---

### Example 9: Health Check

**Request:**

```bash
curl http://localhost:3000/api/health
```

**Response (200 OK):**

```json
{
  "success": true
}
```

---

## Database Schema

### Users Table

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | SERIAL | PRIMARY KEY | Auto-incrementing user ID |
| `role_id` | INTEGER | FOREIGN KEY (roles.id) | User's assigned role |
| `name` | VARCHAR(255) | NOT NULL | User's full name |
| `email` | VARCHAR(255) | UNIQUE, NOT NULL | User's email address |
| `password_hash` | VARCHAR(255) | NOT NULL | Bcrypt hashed password (never plaintext) |
| `last_login_at` | TIMESTAMP | NULLABLE | Timestamp of last login |
| `created_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | Account creation date |
| `updated_at` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | Last update date |

### Roles Table

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | SERIAL | PRIMARY KEY | Auto-incrementing role ID |
| `name` | VARCHAR(100) | UNIQUE, NOT NULL | Role name (e.g., "admin", "user") |
| `description` | VARCHAR(500) | NULLABLE | Role description |

### Recommended Indexes

```sql
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role_id ON users(role_id);
CREATE INDEX idx_users_created_at ON users(created_at DESC);
```

### Redis Keys

Refresh tokens are stored in Redis with the following pattern:

```
refresh:<token_value> => userId
```

Reset codes are stored as:

```
reset_code:<email> => code
reset_token:<reset_token> => email
```

---

## Token Management

### Token Lifecycle

```
┌─────────────────────────────────────┐
│ User Login                          │
└─────────────────────────────────────┘
           ↓
┌─────────────────────────────────────┐
│ Generate JWT Access Token (15 min)  │
│ Generate Refresh Token (30 days)    │
│ Store refresh token in Redis        │
│ Set HttpOnly Cookie                 │
└─────────────────────────────────────┘
           ↓
┌─────────────────────────────────────┐
│ Access Token Expires                │
│ → Call /api/auth/refresh            │
└─────────────────────────────────────┘
           ↓
┌─────────────────────────────────────┐
│ Validate Refresh Token from Cookie  │
│ Generate New Access Token           │
│ Optionally Rotate Refresh Token     │
└─────────────────────────────────────┘
```

### Security Features

- **Bcrypt Hashing** - Passwords are hashed with bcrypt (not stored plaintext)
- **HttpOnly Cookies** - Refresh tokens stored in secure, httpOnly cookies
- **Redis TTL** - Tokens automatically expire in Redis
- **Rate Limiting** - Protection against brute-force login attempts
- **JWT Expiration** - Access tokens have short expiration (15 minutes default)
- **Token Rotation** - Refresh tokens can be rotated on each use

---

## Error Handling

### Common HTTP Response Codes

| Status | Meaning | Cause |
|--------|---------|-------|
| **200** | OK | Request successful |
| **201** | Created | User registered successfully |
| **400** | Bad Request | Invalid input or validation error |
| **401** | Unauthorized | Missing/invalid auth token or credentials |
| **409** | Conflict | Resource already exists (e.g., email taken) |
| **500** | Internal Server Error | Server or database error |

### Common Error Responses

#### Invalid Credentials

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Invalid email or password"
}
```

#### Email Already Registered

```json
{
  "statusCode": 409,
  "error": "Conflict",
  "message": "This email is already registered"
}
```

#### Expired Refresh Token

```json
{
  "statusCode": 401,
  "error": "Unauthorized",
  "message": "Expired refresh token"
}
```

#### Invalid Reset Code

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Invalid or expired reset code"
}
```

#### Missing Authorization Header

```json
{
  "statusCode": 401,
  "error": "Unauthorized",
  "message": "Missing or invalid authorization token"
}
```

### Troubleshooting Common Issues

| Issue | Solution |
|-------|----------|
| "Invalid email or password" on login | Verify credentials are correct; check user exists in database |
| "This email is already registered" | Use different email or reset password instead |
| "Expired refresh token" | User must log in again |
| "Missing or invalid authorization token" | Include valid JWT in `Authorization: Bearer <token>` header |
| Rate limit exceeded | Wait before retrying (100 requests/minute) |
| SMTP/Email errors | Verify SMTP configuration and credentials in `.env` |

---

## Development

### Project Structure

```
auth-service/
├── src/
│   ├── index.ts                     # Main entry point & server setup
│   ├── config/
│   │   └── auth.ts                  # Authentication configuration
│   ├── contracts/                   # OpenAPI/TypeBox schemas
│   │   ├── openapi.contract.ts
│   │   ├── auth/
│   │   │   ├── register.contract.ts
│   │   │   ├── login.contract.ts
│   │   │   ├── refresh.contract.ts
│   │   │   ├── logout.contract.ts
│   │   │   ├── profile.contract.ts
│   │   │   ├── forgot-password.contract.ts
│   │   │   ├── verify-reset-code.contract.ts
│   │   │   └── reset-password.contract.ts
│   │   └── common/
│   │       ├── auth.contract.ts
│   │       └── response.contract.ts
│   ├── db/
│   │   ├── kysely.ts                # Database connection
│   │   └── types.ts                 # Database schema types
│   ├── dto/
│   │   └── register.dto.ts          # Data transfer objects
│   ├── errors/
│   │   ├── auth.ts                  # Auth-specific errors
│   │   ├── handler.ts               # Global error handler
│   │   ├── pg.ts                    # PostgreSQL errors
│   │   ├── ratelimit.ts             # Rate limit errors
│   │   ├── redis.ts                 # Redis errors
│   │   └── validation.ts            # Validation errors
│   ├── middlewares/
│   │   └── authenticate.ts          # JWT authentication middleware
│   ├── models/
│   │   ├── role.model.ts            # Role data model
│   │   └── user.model.ts            # User data model
│   ├── repositories/
│   │   └── user.repository.ts       # User data access layer
│   ├── routes/
│   │   ├── auth/
│   │   │   ├── routes.ts            # Auth route registration
│   │   │   ├── register.route.ts
│   │   │   ├── login.route.ts
│   │   │   ├── refresh.route.ts
│   │   │   ├── logout.route.ts
│   │   │   ├── profile.route.ts
│   │   │   ├── forgot-password.route.ts
│   │   │   ├── verify-reset-code.route.ts
│   │   │   └── reset-password.route.ts
│   │   └── health/
│   │       ├── routes.ts
│   │       └── check.routes.ts
│   ├── services/
│   │   ├── email.ts                 # Email service (SMTP)
│   │   └── auth/
│   │       ├── index.ts             # Auth service exports
│   │       ├── password.service.ts  # Password hashing & reset
│   │       ├── token.service.ts     # JWT & refresh token logic
│   │       └── user.service.ts      # User registration & login
│   ├── shared/
│   │   ├── constants/
│   │   │   └── dummy-hash.ts        # Bcrypt timing attack prevention
│   │   ├── helpers/
│   │   │   ├── cookie.ts            # Cookie management
│   │   │   ├── create-response.ts   # Response formatting
│   │   │   └── http-error.ts        # HTTP error creation
│   │   └── mappers/
│   │       ├── to-db.ts             # DTO → DB mapping
│   │       └── to-model.ts          # DB → Model mapping
│   └── types/
│       └── token.type.ts            # Token type definitions
├── tests/                           # Test files
├── package.json
├── tsconfig.json
├── eslint.config.mjs
└── README.md
```

### Key Technologies

- **Fastify** - High-performance web framework
- **TypeBox** - Type-safe schema validation
- **JWT** - Stateless token authentication
- **Redis** - Fast token/session storage
- **PostgreSQL** - Persistent user database
- **Kysely** - Type-safe SQL query builder
- **Bcrypt** - Secure password hashing
- **Nodemailer** - Email sending

### Building for Production

```bash
npm run build
# Output goes to dist/ directory
```

### Code Quality

The project uses:
- **TypeScript** - Static type checking
- **ESLint** - Code style enforcement
- **TypeBox** - Runtime type validation

---

## Integration Guide

### Step 1: Import the Service

Other services can authenticate with the auth-service:

```typescript
// Make HTTP requests
const login = async (email: string, password: string) => {
  const response = await fetch('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  return response.json();
};

const getProfile = async (accessToken: string) => {
  const response = await fetch('http://localhost:3000/api/auth/profile', {
    headers: { 
      'Authorization': `Bearer ${accessToken}`
    }
  });
  return response.json();
};
```

### Step 2: Handle Tokens in Client Applications

**Web Application (Browser):**

```javascript
// 1. Login and get access token
const loginResponse = await fetch('http://localhost:3000/api/auth/login', {
  method: 'POST',
  credentials: 'include',  // Send/receive cookies
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password })
});

const { data } = await loginResponse.json();
const { accessToken } = data;

// 2. Store access token (in memory, sessionStorage, or Redux state) [IMPORTANT] use cookie httpOnly instead of session storage
sessionStorage.setItem('access_token', accessToken);
sessionStorage.setItem('refresh_token', refreshToken);

// 3. Use access token in subsequent requests
const profileResponse = await fetch('http://localhost:3000/api/auth/profile', {
  headers: { 'Authorization': `Bearer ${accessToken}` }
});

// 4. When access token expires, call /refresh
const refreshResponse = await fetch('http://localhost:3000/api/auth/refresh', {
  method: 'POST',
  credentials: 'include'  // Send refresh_token cookie
});

const newAccessToken = refreshResponse.data.accessToken;
```

### Step 3: Log out Users

```javascript
// Clear local tokens
sessionStorage.removeItem('access_token');
sessionStorage.removeItem('refresh_token');

// Call logout endpoint (clears refresh token)
await fetch('http://localhost:3000/api/auth/logout', {
  method: 'POST',
  credentials: 'include'
});
```

### Step 4: Best Practices

1. **Never expose refresh tokens** - Keep them in httpOnly cookies
2. **Store access tokens securely** - Use sessionStorage or memory (not localStorage)
3. **Validate tokens on server** - Don't trust client-side token checks
4. **Use HTTPS in production** - Prevent token interception
5. **Rotate refresh tokens** - Optionally rotate on each use
6. **Handle token expiration** - Transparently refresh expired tokens
7. **Clear tokens on logout** - Remove from client storage and invalidate on server

---

## Troubleshooting

### Service won't start

**Problem:** Port already in use

```bash
# Find and kill process on port 3000
lsof -i :3000
kill -9 <PID>
```

**Problem:** Database connection error

```bash
# Test PostgreSQL connection
psql -h localhost -U your_db_user -d your_database

# Verify DATABASE_URL in .env
```

**Problem:** Redis connection error

```bash
# Verify Redis is running
redis-cli ping
# Should return: PONG

# Check REDIS_URL in .env
```

### Authentication issues

**Problem:** Invalid JWT secret

```bash
# JWT_SECRET must be at least 32 characters
# Regenerate with: openssl rand -hex 32
```

**Problem:** Token always expires immediately

```bash
# Check ACCESS_TOKEN_TTL in .env (should be in seconds)
# Default is 900 (15 minutes)
```

### Email/Password reset not working

**Problem:** Emails not being sent

```bash
# Verify SMTP credentials in .env
# Test with:
npm run dev  # Check console for SMTP errors

# Common issues:
# - Gmail requires "App Password" (not regular password)
# - Check that SMTP_FROM email matches authentication
```

**Problem:** Reset codes not expiring

```bash
# Check RESET_CODE_TTL in .env (should be in seconds)
# Default is 900 (15 minutes)
```

### Performance issues

**Problem:** Slow login responses

```bash
# Check database indexes
psql -c "SELECT * FROM pg_indexes WHERE tablename='users';"

# Ensure indexes exist on email column
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
```

**Problem:** Redis memory growing

```bash
# Redis keys should auto-expire via TTL
# Check Redis info:
redis-cli INFO memory

# If growth is abnormal, check for keys without TTL
redis-cli KEYS "*" | head
```

---

## Support & Contact

For issues, questions, or contributions:

1. Check this README and Troubleshooting section
2. Review OpenAPI docs at `http://localhost:3000/docs`
3. Check server logs with `NODE_ENV=development npm run dev`
4. Review code comments in service files

---

## License

ISC

---

**Last Updated:** June 2026  
**Version:** 1.0.0
