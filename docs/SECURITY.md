# 🔐 Security Documentation - HK Client Manager CRM

## 📋 Overview
This document outlines all security measures implemented in the HK Client Manager CRM platform.

## 🔑 Authentication & Authorization

### 2-Factor Authentication (2FA)
- **Implementation**: Speakeasy library with TOTP
- **Method**: Google Authenticator compatible
- **Enforcement**: Mandatory for all users
- **Setup**: QR code provided during registration

### Password Security
- **Hashing**: bcrypt with 12 rounds
- **Minimum length**: 8 characters
- **Requirements**: Must contain letters and numbers
- **Storage**: Never stored in plain text

### Session Management
- **Token type**: JWT stored in HTTP-only cookies
- **Token expiry**: 15 minutes
- **Refresh token**: 7 days
- **Session timeout**: 15 minutes of inactivity
- **Cookie flags**: Secure, HttpOnly, SameSite=Strict

### Role-Based Access Control
| Role | Permissions |
|------|------------|
| **Admin** | Full system access, user management, settings |
| **Manager** | Create/edit clients & companies, view reports |
| **Assistant** | View and update client status, add notes |

## 🛡️ API Security

### Rate Limiting
| Endpoint Type | Limit | Window |
|--------------|-------|--------|
| General API | 100 requests | 15 minutes |
| Authentication | 5 attempts | 15 minutes |
| File Upload | 50 uploads | 1 hour |

### CSRF Protection
- **Library**: csurf
- **Token location**: HTTP-only cookies
- **Required for**: All POST, PUT, PATCH, DELETE requests
- **Excluded**: GET requests, auth endpoints

### Request Validation
- **Library**: express-validator
- **Coverage**: All input fields
- **Sanitization**: Trim strings, escape HTML
- **Type checking**: Numbers, dates, emails, etc.

## 📁 File Security

### Upload Security
- **Storage location**: Outside public root (`/var/data/crm/uploads`)
- **Max file size**: 10MB
- **Allowed types**: JPG, PNG, PDF, DOC, DOCX
- **Validation**: MIME type, extension, file signature
- **Virus scanning**: Optional (ClamAV integration ready)

### Access Control
- **Authentication required**: Yes
- **Public access**: None
- **Download logging**: Every access recorded
- **URL expiration**: Not applicable (session-based)

## 🗄️ Database Security

### Connection Security
- **Localhost only**: Database binds to 127.0.0.1
- **SSL**: Required in production
- **Authentication**: Username/password required

### SQL Injection Protection
- **ORM**: Sequelize with parameterized queries
- **Validation**: All inputs validated
- **Escaping**: Automatic escaping of special characters

### Data Encryption
- **Passwords**: bcrypt hashed
- **2FA secrets**: Stored in database (base32)
- **File content**: Not encrypted (file system permissions)

## 📊 Audit Logging

### Logged Events
| Action | Entity | Details |
|--------|--------|---------|
| CREATE | All | User, timestamp, IP |
| UPDATE | All | Before/after values |
| DELETE | All | Deleted record info |
| VIEW | Sensitive | Client, document access |
| LOGIN | User | Success/failure, IP |
| 2FA_VERIFY | User | Success/failure |

### Log Retention
- **Duration**: 90 days
- **Cleanup**: Automatic daily
- **Storage**: Database table `activity_logs`
- **Access**: Admin only

## 🔄 Backup & Recovery

### Backup Schedule
- **Frequency**: Daily at 2:00 AM
- **Type**: Full database + file uploads
- **Retention**: 30 days
- **Location**: `/backups` directory

### Backup Contents
1. **Database dump**: Complete SQL backup
2. **Uploaded files**: Compressed archive
3. **Metadata**: Backup timestamp, size, checksum

### Recovery Process
```bash
# List available backups
npm run backup:list

# Restore specific backup
npm run restore
# Follow interactive prompts