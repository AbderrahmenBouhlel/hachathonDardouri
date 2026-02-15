import express from 'express';
import multer from 'multer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// Configuration
const CONFIG = {
  MAX_FILE_SIZE: 5 * 1024 * 1024, // 5MB
  ALLOWED_TYPES: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'],
  ALLOWED_EXTENSIONS: ['.jpg', '.jpeg', '.png', '.gif', '.webp'],
  UPLOAD_DIR: path.join(__dirname, 'uploads'),
  CLEANUP_INTERVAL: 60 * 60 * 1000, // Run cleanup every hour
  FILE_MAX_AGE: 24 * 60 * 60 * 1000, // 24 hours in milliseconds
};

// Ensure upload directory exists
if (!fs.existsSync(CONFIG.UPLOAD_DIR)) {
  fs.mkdirSync(CONFIG.UPLOAD_DIR, { recursive: true });
}

// In-memory store for file metadata (in production, use a database)
const fileStore = new Map();
const hashIndex = new Map(); // Maps file hash to file info

// Middleware
app.use(cors());
app.use(express.json());

// Serve uploaded files statically
app.use('/uploads', express.static(CONFIG.UPLOAD_DIR));

// Helper: Calculate file hash
function calculateFileHash(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

// Helper: Get file extension
function getFileExtension(filename) {
  return path.extname(filename).toLowerCase();
}

// Helper: Validate file type
function validateFileType(file) {
  const ext = getFileExtension(file.originalname);
  const isValidExt = CONFIG.ALLOWED_EXTENSIONS.includes(ext);
  const isValidMime = CONFIG.ALLOWED_TYPES.includes(file.mimetype);
  return isValidExt && isValidMime;
}

// Helper: Format bytes to human readable
function formatBytes(bytes, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

// Configure multer for memory storage (we'll handle disk storage manually for deduplication)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: CONFIG.MAX_FILE_SIZE,
  },
  fileFilter: (req, file, cb) => {
    if (!validateFileType(file)) {
      return cb(new Error('Invalid file type. Only JPG, PNG, GIF, and WEBP images are allowed.'), false);
    }
    cb(null, true);
  },
});

// Cleanup function: Remove files older than 24 hours
function cleanupOldFiles() {
  console.log('Running cleanup task...');
  const now = Date.now();
  let deletedCount = 0;
  let freedSpace = 0;

  for (const [fileId, fileInfo] of fileStore.entries()) {
    const age = now - fileInfo.uploadedAt;
    
    if (age > CONFIG.FILE_MAX_AGE) {
      try {
        // Only delete physical file if no other uploads reference it
        const hashInfo = hashIndex.get(fileInfo.hash);
        if (hashInfo && hashInfo.refCount <= 1) {
          if (fs.existsSync(fileInfo.filePath)) {
            const stats = fs.statSync(fileInfo.filePath);
            fs.unlinkSync(fileInfo.filePath);
            freedSpace += stats.size;
          }
          hashIndex.delete(fileInfo.hash);
        } else if (hashInfo) {
          // Decrement reference count
          hashInfo.refCount--;
        }
        
        fileStore.delete(fileId);
        deletedCount++;
      } catch (error) {
        console.error(`Error deleting file ${fileId}:`, error.message);
      }
    }
  }

  if (deletedCount > 0) {
    console.log(`Cleanup complete: Removed ${deletedCount} old files, freed ${formatBytes(freedSpace)}`);
  }
}

// Start cleanup interval
setInterval(cleanupOldFiles, CONFIG.CLEANUP_INTERVAL);

// Run cleanup on startup
cleanupOldFiles();

// Upload endpoint
app.post('/api/upload', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file provided',
      });
    }

    // Calculate file hash for duplicate detection
    const fileHash = calculateFileHash(req.file.buffer);

    // Check for duplicate
    const existingFile = hashIndex.get(fileHash);
    if (existingFile) {
      // Duplicate found - reuse existing file
      const fileId = uuidv4();
      const fileInfo = {
        id: fileId,
        originalName: req.file.originalname,
        hash: fileHash,
        size: req.file.size,
        mimeType: req.file.mimetype,
        uploadedAt: Date.now(),
        filePath: existingFile.filePath,
        isDuplicate: true,
        originalUploadId: existingFile.originalId,
      };

      fileStore.set(fileId, fileInfo);
      existingFile.refCount++;

      console.log(`Duplicate detected: ${req.file.originalname} -> reusing existing file`);

      return res.status(200).json({
        success: true,
        message: 'File uploaded successfully (duplicate detected, reused existing storage)',
        file: {
          id: fileId,
          name: req.file.originalname,
          size: formatBytes(req.file.size),
          sizeBytes: req.file.size,
          isDuplicate: true,
          url: `/uploads/${path.basename(existingFile.filePath)}`,
        },
      });
    }

    // New file - save to disk
    const fileId = uuidv4();
    const ext = getFileExtension(req.file.originalname);
    const filename = `${fileId}${ext}`;
    const filePath = path.join(CONFIG.UPLOAD_DIR, filename);

    fs.writeFileSync(filePath, req.file.buffer);

    const fileInfo = {
      id: fileId,
      originalName: req.file.originalname,
      hash: fileHash,
      size: req.file.size,
      mimeType: req.file.mimetype,
      uploadedAt: Date.now(),
      filePath: filePath,
      isDuplicate: false,
    };

    fileStore.set(fileId, fileInfo);
    hashIndex.set(fileHash, {
      filePath: filePath,
      originalId: fileId,
      refCount: 1,
    });

    console.log(`New file uploaded: ${req.file.originalname} (${formatBytes(req.file.size)})`);

    res.status(200).json({
      success: true,
      message: 'File uploaded successfully',
      file: {
        id: fileId,
        name: req.file.originalname,
        size: formatBytes(req.file.size),
        sizeBytes: req.file.size,
        isDuplicate: false,
        url: `/uploads/${filename}`,
      },
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error during upload',
    });
  }
});

// Get upload stats
app.get('/api/stats', (req, res) => {
  let totalSize = 0;
  let duplicateCount = 0;
  const uniqueFiles = new Set();

  for (const fileInfo of fileStore.values()) {
    totalSize += fileInfo.size;
    if (fileInfo.isDuplicate) {
      duplicateCount++;
    }
    uniqueFiles.add(fileInfo.hash);
  }

  res.json({
    success: true,
    stats: {
      totalFiles: fileStore.size,
      uniqueFiles: uniqueFiles.size,
      duplicatesDetected: duplicateCount,
      totalStorageUsed: formatBytes(totalSize),
      totalStorageBytes: totalSize,
      maxFileSize: formatBytes(CONFIG.MAX_FILE_SIZE),
      allowedTypes: CONFIG.ALLOWED_TYPES,
      cleanupInterval: '1 hour',
      fileMaxAge: '24 hours',
    },
  });
});

// Get all files
app.get('/api/files', (req, res) => {
  const files = Array.from(fileStore.values()).map(file => ({
    id: file.id,
    name: file.originalName,
    size: formatBytes(file.size),
    sizeBytes: file.size,
    uploadedAt: new Date(file.uploadedAt).toISOString(),
    isDuplicate: file.isDuplicate,
    url: `/uploads/${path.basename(file.filePath)}`,
  }));

  // Sort by upload time (newest first)
  files.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));

  res.json({
    success: true,
    files,
  });
});

// Delete file endpoint
app.delete('/api/files/:id', (req, res) => {
  const { id } = req.params;
  const fileInfo = fileStore.get(id);

  if (!fileInfo) {
    return res.status(404).json({
      success: false,
      error: 'File not found',
    });
  }

  try {
    const hashInfo = hashIndex.get(fileInfo.hash);
    if (hashInfo && hashInfo.refCount <= 1) {
      // Last reference - delete physical file
      if (fs.existsSync(fileInfo.filePath)) {
        fs.unlinkSync(fileInfo.filePath);
      }
      hashIndex.delete(fileInfo.hash);
    } else if (hashInfo) {
      // Decrement reference count
      hashInfo.refCount--;
    }

    fileStore.delete(id);

    res.json({
      success: true,
      message: 'File deleted successfully',
    });
  } catch (error) {
    console.error('Delete error:', error);
    res.status(500).json({
      success: false,
      error: 'Error deleting file',
    });
  }
});

// Manual cleanup trigger (for testing)
app.post('/api/cleanup', (req, res) => {
  cleanupOldFiles();
  res.json({
    success: true,
    message: 'Cleanup triggered',
  });
});

// Error handling middleware
app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        error: `File too large. Maximum size is ${formatBytes(CONFIG.MAX_FILE_SIZE)}`,
      });
    }
    return res.status(400).json({
      success: false,
      error: error.message,
    });
  }

  if (error) {
    return res.status(400).json({
      success: false,
      error: error.message,
    });
  }

  next();
});

app.listen(PORT, () => {
  console.log(`Secure Upload Server running on port ${PORT}`);
  console.log(`Configuration:`);
  console.log(`  - Max file size: ${formatBytes(CONFIG.MAX_FILE_SIZE)}`);
  console.log(`  - Allowed types: ${CONFIG.ALLOWED_TYPES.join(', ')}`);
  console.log(`  - Upload directory: ${CONFIG.UPLOAD_DIR}`);
  console.log(`  - Cleanup interval: 1 hour`);
  console.log(`  - File max age: 24 hours`);
});
