# Audit Service

A comprehensive audit logging service built with **Fastify** and **Kysely ORM** for tracking user actions across your application. This service provides endpoints to log and retrieve audit trails with filtering capabilities.

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Prerequisites](#prerequisites)
- [Installation & Setup](#installation--setup)
- [Environment Variables](#environment-variables)
- [Running the Service](#running-the-service)
- [API Endpoints](#api-endpoints)
- [Request & Response Examples](#request--response-examples)
- [Database Schema](#database-schema)
- [Error Handling](#error-handling)
- [Development](#development)
- [Integration Guide](#integration-guide)
- [Troubleshooting](#troubleshooting)

## Overview

The Audit Service is a microservice designed to:
- **Log user actions** (CREATE, UPDATE, DELETE) on entities
- **Track actors** and entity changes with timestamps
- **Query audit trails** with filtering and pagination
- **Generate automatic messages** for common audit events
- **Maintain audit compliance** across the application

This service is essential for maintaining transparency, compliance, and debugging in a distributed system.

## Features

✅ **Action Logging** - Log CREATE, UPDATE, and DELETE actions with custom messages  
✅ **Flexible Filtering** - Filter audit logs by entity type, action type, and pagination  
✅ **Auto Message Generation** - Automatic message creation for standard actions  
✅ **Type-Safe** - Built with TypeScript for reliability  
✅ **Efficient Querying** - Pagination support for large audit trails  
✅ **Single Record Lookup** - Fetch individual audit entries by ID  
✅ **Error Resilience** - Graceful error handling with logging

## Prerequisites

Before setting up the audit-service, ensure you have:

- **Node.js** >= 18.0.0
- **npm** or **yarn**
- **PostgreSQL** >= 12.0 (database)
- Basic understanding of REST APIs and audit logging

## Installation & Setup

### 1. Install Dependencies

```bash
cd audit-service
npm install
```

### 2. Configure Database

Ensure your PostgreSQL database is running and create the required table:

```sql
CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(255) PRIMARY KEY,
  actor_id VARCHAR(255) NOT NULL,
  entity_id VARCHAR(255) NOT NULL,
  entity_type VARCHAR(255) NOT NULL,
  action VARCHAR(50) NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'DELETE')),
  message VARCHAR(1000),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- Create indexes for better query performance
CREATE INDEX idx_audit_entity_type ON audit_logs(entity_type);
CREATE INDEX idx_audit_action ON audit_logs(action);
CREATE INDEX idx_audit_created_at ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_actor_id ON audit_logs(actor_id);
```

### 3. Set Environment Variables

Create a `.env` file in the `audit-service` directory with the required variables (see [Environment Variables](#environment-variables) section).

## Environment Variables

Create a `.env` file in the root of `audit-service`:

```bash
# PostgreSQL Connection
DB_URL=postges://your_db_user:your_db_password@localhost:5432/your_database_name

# Service Configuration
PORT=3001
```

## Running the Service

### Development Mode (with auto-reload)

```bash
npm run dev
```

The service will start on `http://localhost:3001` by default.

### Production Mode

```bash
npm run build
npm start
```

### Verify Service is Running

```bash
# Check health
curl http://localhost:3001/
```

## API Endpoints

### Endpoint Summary Table

| Method | Endpoint | Purpose | Query Params |
|--------|----------|---------|--------------|
| **POST** | `/api/audit/log` | Create audit log entry | N/A |
| **GET** | `/api/audit` | Retrieve audit logs with filters | `entityType`, `action`, `limit`, `page` |
| **GET** | `/api/audit/:id` | Retrieve an audit log by ID | `id` |

---

### Detailed Endpoint Documentation

#### 1. Create Audit Log

**POST** `/api/audit/log`

Create a new audit log entry for an action performed by a user.

**Request Body:**

```json
{
  "actorId": "user-123",
  "entityId": "plant-456",
  "entityType": "Plant",
  "action": "CREATE",
  "message": "User created a new plant entry"  // Optional - auto-generated if not provided
}
```

**Request Parameters:**

| Parameter | Type | Required | Constraints | Description |
|-----------|------|----------|-------------|-------------|
| `actorId` | string | ✅ Yes | 1-255 chars | User/actor performing the action |
| `entityId` | string | ✅ Yes | 1-255 chars | ID of the entity being acted upon |
| `entityType` | string | ✅ Yes | 1-255 chars | Type of entity (e.g., "Plant", "User") |
| `action` | string | ✅ Yes | CREATE, UPDATE, DELETE | Type of action performed |
| `message` | string | ❌ No | Max 1000 chars | Custom message (auto-generated if omitted) |

**Response (Success - 200 OK):**

```json
{
  "success": true,
  "data": {
    "id": "018f47d8-b7f5-7a34-9f12-abcdef123456",
    "actorId": "user-123",
    "entityId": "plant-456",
    "entityType": "Plant",
    "action": "CREATE",
    "message": "User user-123 created Plant plant-456",
    "createdAt": "2025-03-15T10:30:45.123Z"
  }
}
```

---

#### 2. Get Audit Logs

**GET** `/api/audit`

Retrieve audit logs with optional filtering and pagination.

**Query Parameters:**

| Parameter | Type | Default | Constraints | Description |
|-----------|------|---------|-------------|-------------|
| `entityType` | string | N/A | Optional | Filter by entity type (e.g., "Plant") |
| `action` | string | N/A | CREATE, UPDATE, DELETE | Filter by action type |
| `limit` | integer | 20 | 1-100 | Records per page |
| `page` | integer | 1 | Min 1 | Page number |

**Response (Success - 200 OK):**

```json
{
  "success": true,
  "data": [
    {
      "id": "018f47d8-b7f5-7a34-9f12-abcdef123456",
      "actorId": "user-123",
      "entityId": "plant-456",
      "entityType": "Plant",
      "action": "CREATE",
      "message": "User user-123 created Plant plant-456",
      "createdAt": "2025-03-15T10:30:45.123Z"
    },
    {
      "id": "018f47d9-c8g6-8b45-0g23-bcdefg234567",
      "actorId": "user-124",
      "entityId": "plant-456",
      "entityType": "Plant",
      "action": "UPDATE",
      "message": "User user-124 updated Plant plant-456",
      "createdAt": "2025-03-15T11:45:30.456Z"
    }
  ]
}
```

---

#### 3. Get Audit Log by ID

**GET** `/api/audit/:id`

Retrieve a single audit log entry by its unique ID.

**Path Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `id` | string | ✅ Yes | The unique audit entry ID |

**Response (Success - 200 OK):**

```json
{
  "success": true,
  "data": {
    "id": "018f47d8-b7f5-7a34-9f12-abcdef123456",
    "actorId": "user-123",
    "entityId": "plant-456",
    "entityType": "Plant",
    "action": "CREATE",
    "message": "User user-123 created Plant plant-456",
    "createdAt": "2025-03-15T10:30:45.123Z"
  }
}
```

**Response (Not Found - 404):**

```json
{
  "success": false,
  "error": "Audit record not found"
}
```

---

## Request & Response Examples

### Example 1: Create Audit Log for Plant Creation

**Request:**

```bash
curl -X POST http://localhost:3001/api/audit/log \
  -H "Content-Type: application/json" \
  -d '{
    "actorId": "user-john-123",
    "entityId": "plant-bamboo-001",
    "entityType": "Plant",
    "action": "CREATE",
    "message": "John created a new bamboo plant"
  }'
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": "018f47d8-b7f5-7a34-9f12-abcdef123456",
    "actorId": "user-john-123",
    "entityId": "plant-bamboo-001",
    "entityType": "Plant",
    "action": "CREATE",
    "message": "John created a new bamboo plant",
    "createdAt": "2025-03-15T10:30:45.123Z"
  }
}
```

### Example 2: Auto-Generate Message

**Request:**

```bash
curl -X POST http://localhost:3001/api/audit/log \
  -H "Content-Type: application/json" \
  -d '{
    "actorId": "user-jane-456",
    "entityId": "user-profile-789",
    "entityType": "UserProfile",
    "action": "UPDATE"
  }'
```

**Response (Note: message is auto-generated):**

```json
{
  "success": true,
  "data": {
    "id": "018f47d9-c8g6-8b45-0g23-bcdefg234567",
    "actorId": "user-jane-456",
    "entityId": "user-profile-789",
    "entityType": "UserProfile",
    "action": "UPDATE",
    "message": "User user-jane-456 updated UserProfile user-profile-789",
    "createdAt": "2025-03-15T11:20:15.789Z"
  }
}
```

### Example 3: Filter by Entity Type and Action

**Request:**

```bash
curl "http://localhost:3001/api/audit?entityType=Plant&action=CREATE&limit=5&page=1"
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "018f47d8-b7f5-7a34-9f12-abcdef123456",
      "actorId": "user-123",
      "entityId": "plant-456",
      "entityType": "Plant",
      "action": "CREATE",
      "message": "User user-123 created Plant plant-456",
      "createdAt": "2025-03-15T10:30:45.123Z"
    }
  ]
}
```

### Example 4: Retrieve All Recent Logs (Paginated)

**Request:**

```bash
curl "http://localhost:3001/api/audit?limit=20&page=1"
```

---

## Database Schema

### audit_logs Table

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | VARCHAR(255) | PRIMARY KEY | Unique identifier (UUID v7) |
| `actor_id` | VARCHAR(255) | NOT NULL | ID of the user/service performing action |
| `entity_id` | VARCHAR(255) | NOT NULL | ID of the entity being acted upon |
| `entity_type` | VARCHAR(255) | NOT NULL | Type of entity (e.g., "Plant", "User") |
| `action` | VARCHAR(50) | NOT NULL, CHECK | Action type: CREATE, UPDATE, DELETE |
| `message` | VARCHAR(1000) | NULLABLE | Description of the action |
| `created_at` | TIMESTAMP | NOT NULL, DEFAULT CURRENT_TIMESTAMP | When the action occurred |

### Recommended Indexes

```sql
CREATE INDEX idx_audit_entity_type ON audit_logs(entity_type);
CREATE INDEX idx_audit_action ON audit_logs(action);
CREATE INDEX idx_audit_created_at ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_actor_id ON audit_logs(actor_id);
```

---

## Error Handling

### Common HTTP Response Codes

| Status | Meaning | Cause |
|--------|---------|-------|
| **200** | OK | Request successful |
| **400** | Bad Request | Invalid request body or parameters |
| **500** | Internal Server Error | Database or server error |

### Validation Errors

If required fields are missing or invalid:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "body/actorId must be string"
}
```

### Common Issues & Solutions

| Issue | Solution |
|-------|----------|
| Database connection refused | Verify PostgreSQL is running and `.env` has correct credentials |
| "message" field is too long | Keep custom messages under 1000 characters |
| IDs too long | Keep `actorId`, `entityId`, `entityType` under 255 characters |
| Invalid action type | Use only: CREATE, UPDATE, DELETE |

---

## Development

### Project Structure

```
audit-service/
├── src/
│   ├── index.ts              # Main entry point & route definitions
│   ├── service.ts            # Business logic & service layer
│   ├── repo.ts               # Data access layer
│   ├── db/
│   │   ├── kysely.ts         # Database connection setup
│   │   └── types.ts          # Database schema types
│   ├── helpers/
│   │   └── build-message.ts  # Auto-message generation
│   ├── mappers/
│   │   ├── to-audit.ts       # Map DB rows to Audit type
│   │   └── to-db.ts          # Map DTO to DB insert format
│   └── types/
│       ├── audit.type.ts     # Audit data type
│       ├── action.type.ts    # Action enum
│       ├── dto.type.ts       # Data transfer objects
│       └── filter.type.ts    # Filter/query types
├── package.json
├── tsconfig.json
└── README.md
```

### Key Technologies

- **Fastify** - Lightweight web framework
- **Kysely** - Type-safe SQL query builder
- **PostgreSQL** - Persistent data storage
- **TypeScript** - Type safety
- **UUID v7** - Unique identifiers with timestamp ordering

### Running Tests

```bash
npm test
```

### Building for Production

```bash
npm run build
# Output goes to dist/ directory
```

---

## Integration Guide

### Step 1: Import the Service

When integrating with other services (e.g., auth-service, upload-endpoint):

```typescript
import { audit } from './audit-service';

// Or make HTTP requests
const logAudit = async (actorId, entityId, entityType, action) => {
  const response = await fetch('http://localhost:3001/api/audit/log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      actorId,
      entityId,
      entityType,
      action
    })
  });
  return response.json();
};
```

### Step 2: Log Actions in Your Services

**In Plant Service:**

```typescript
// After creating a plant
await logAudit('user-123', 'plant-456', 'Plant', 'CREATE');

// After updating a plant
await logAudit('user-123', 'plant-456', 'Plant', 'UPDATE');

// After deleting a plant
await logAudit('user-123', 'plant-456', 'Plant', 'DELETE');
```

**In Auth Service:**

```typescript
// After user registration
await logAudit(newUserId, newUserId, 'User', 'CREATE');

// After password change
await logAudit(userId, userId, 'User', 'UPDATE');
```

### Step 3: Query Audit Trails

```typescript
// Get all user-related audits
const userAudits = await fetch(
  'http://localhost:3001/api/audit?entityType=User&limit=20&page=1'
);

// Get all deletion operations
const deletions = await fetch(
  'http://localhost:3001/api/audit?action=DELETE&limit=50'
);
```

### Step 4: Best Practices

1. **Always use consistent entity types** across your codebase
2. **Log sensitive operations** (delete, password change, role changes)
3. **Use meaningful messages** for complex operations
4. **Include actor context** to track who performed each action
5. **Handle audit failures gracefully** - don't let audit logging block main operations
6. **Monitor audit logs** for security anomalies

---

## Troubleshooting

### Service won't start

**Problem:** Port already in use

```bash
# Find and kill process on port 3001
lsof -i :3001
kill -9 <PID>
```

**Problem:** Database connection error

```bash
# Test PostgreSQL connection
psql -h localhost -U your_db_user -d your_database_name

# Verify .env variables match your database
```

### Logs not being saved

**Problem:** Table doesn't exist

```bash
# Recreate the table (see Database Schema section)
```

**Problem:** Database user lacks permissions

```sql
-- Grant necessary permissions
GRANT ALL PRIVILEGES ON audit_logs TO your_db_user;
```

### Queries returning empty results

**Problem:** Filtering with wrong parameter names

```bash
# Use exact parameter names (case-sensitive)
# Correct: ?entityType=Plant
# Wrong: ?EntityType=Plant
```

**Problem:** Page number too high

```bash
# Start from page=1
```

### Performance issues

**Problem:** Large number of audit logs

```sql
-- Ensure indexes are created (see Database Schema)
-- Consider archiving old logs

DELETE FROM audit_logs 
WHERE created_at < NOW() - INTERVAL '1 year';
```

---

## Support & Contact

For issues, questions, or contributions:

1. Check this README and Troubleshooting section
2. Review code comments and type definitions
3. Check server logs with `NODE_ENV=development npm run dev`
4. Open an issue with service logs and example requests

---

## License

ISC

---

**Last Updated:** June 2026  
**Version:** 1.0.0
