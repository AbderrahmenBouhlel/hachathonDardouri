# Secure File Upload System

A production-ready file upload solution with comprehensive security features, storage management, and automatic cleanup mechanisms.

## Features

### Security Features

- **Size Limits**: Maximum 5MB per file to prevent server disk exhaustion
- **Type Validation**: Only accepts image files (JPG, PNG, GIF, WEBP) to block malicious uploads
- **SHA-256 Hashing**: Cryptographic hash verification for duplicate detection
- **Reference Counting**: Smart storage reuse when the same file is uploaded multiple times

### Storage Management

- **Automatic Cleanup**: Files older than 24 hours are automatically deleted
- **Duplicate Detection**: Same file uploaded twice reuses existing storage
- **Reference Tracking**: Physical files only deleted when all references are removed
- **Disk Space Protection**: Prevents server crashes from disk exhaustion

### User Experience

- **Drag & Drop**: Intuitive file upload interface
- **Progress Indicator**: Real-time upload progress feedback
- **Error Handling**: Clear, actionable error messages
- **File Preview**: Thumbnail previews for uploaded images
- **Toast Notifications**: Success/error feedback with Sonner

## Quick Start

### Prerequisites

- Node.js 18+ 
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Start the system
./start.sh
```

Or manually:

```bash
# Terminal 1: Start backend
node server.js

# Terminal 2: Build and serve frontend
npm run build
npm run preview
```

### Access the Application

- **Frontend**: http://localhost:4173
- **Backend API**: http://localhost:3001

## API Endpoints

### Upload File
```http
POST /api/upload
Content-Type: multipart/form-data

file: <binary-file-data>
```

**Response:**
```json
{
  "success": true,
  "message": "File uploaded successfully",
  "file": {
    "id": "uuid",
    "name": "filename.jpg",
    "size": "2.5 MB",
    "sizeBytes": 2621440,
    "isDuplicate": false,
    "url": "/uploads/uuid.jpg"
  }
}
```

### Get Statistics
```http
GET /api/stats
```

**Response:**
```json
{
  "success": true,
  "stats": {
    "totalFiles": 10,
    "uniqueFiles": 7,
    "duplicatesDetected": 3,
    "totalStorageUsed": "15.2 MB",
    "totalStorageBytes": 15938355,
    "maxFileSize": "5 MB",
    "allowedTypes": ["image/jpeg", "image/png", "image/gif", "image/webp"],
    "cleanupInterval": "1 hour",
    "fileMaxAge": "24 hours"
  }
}
```

### List Files
```http
GET /api/files
```

### Delete File
```http
DELETE /api/files/:id
```

### Trigger Cleanup
```http
POST /api/cleanup
```

## Configuration

Edit `server.js` to customize:

```javascript
const CONFIG = {
  MAX_FILE_SIZE: 5 * 1024 * 1024,    // 5MB
  ALLOWED_TYPES: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  ALLOWED_EXTENSIONS: ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
  UPLOAD_DIR: path.join(__dirname, 'uploads'),
  CLEANUP_INTERVAL: 60 * 60 * 1000,   // 1 hour
  FILE_MAX_AGE: 24 * 60 * 60 * 1000,  // 24 hours
};
```

## Architecture

### Backend (Express.js)

- **Multer**: Handles multipart/form-data file uploads
- **Memory Storage**: Files processed in memory for hash calculation
- **SHA-256 Hashing**: Detects duplicates before disk write
- **Reference Counting**: Tracks file usage for safe deletion
- **Cron-like Cleanup**: Interval-based old file removal

### Frontend (React + TypeScript)

- **Drag & Drop**: Native HTML5 drag and drop API
- **Progress Tracking**: Simulated progress with XMLHttpRequest
- **State Management**: React hooks for file and stats management
- **UI Components**: shadcn/ui with Tailwind CSS

### Data Flow

1. User drops/selects file
2. Frontend validates file size and type
3. File sent to backend via multipart/form-data
4. Backend calculates SHA-256 hash
5. Check for existing file with same hash
6. If duplicate: increment reference count, reuse storage
7. If new: save to disk, create metadata entry
8. Return response with file info
9. Auto-cleanup runs hourly to remove old files

## Error Handling

### Client-Side Errors
- File too large (>5MB)
- Invalid file type
- Network errors
- Server unavailable

### Server-Side Errors
- Disk full
- Permission denied
- Hash calculation failure
- File system errors

## Security Considerations

1. **File Type Validation**: Both extension and MIME type checked
2. **Size Limits**: Prevents DoS via large uploads
3. **Hash Verification**: Ensures file integrity
4. **Path Traversal**: Sanitized filenames prevent directory traversal
5. **Auto-Cleanup**: Prevents disk exhaustion attacks

## Production Deployment

### Environment Variables
```bash
PORT=3001
UPLOAD_DIR=/var/uploads
MAX_FILE_SIZE=5242880
NODE_ENV=production
```

### Docker
```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
EXPOSE 3001
CMD ["node", "server.js"]
```

### Reverse Proxy (Nginx)
```nginx
server {
    listen 80;
    server_name uploads.example.com;
    
    client_max_body_size 5M;
    
    location / {
        proxy_pass http://localhost:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

## Testing

### Manual Test Cases

1. **Valid Upload**: Upload a 2MB JPG file → Success
2. **Size Limit**: Upload a 6MB file → Error: "File too large"
3. **Type Validation**: Upload a .exe file → Error: "Invalid file type"
4. **Duplicate**: Upload same file twice → Second shows "Duplicate"
5. **Cleanup**: Wait 24 hours or trigger manual cleanup → Old files removed

### Load Testing
```bash
# Using artillery or k6
k6 run --vus 10 --duration 30s upload-test.js
```

## Troubleshooting

### Port Already in Use
```bash
# Find process using port 3001
lsof -i :3001

# Kill process
kill -9 <PID>
```

### Permission Denied
```bash
# Fix uploads directory permissions
chmod 755 uploads
chown -R $USER:$USER uploads
```

### Disk Full
```bash
# Check disk space
df -h

# Manual cleanup
rm -rf uploads/*
```

## License

MIT License - Feel free to use in your projects!
# HACKATHON
