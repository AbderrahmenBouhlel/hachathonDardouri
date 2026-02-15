import { useState, useEffect, useCallback } from 'react';
import { 
  Upload, 
  FileImage, 
  AlertCircle, 
  CheckCircle, 
  X, 
  Trash2, 
  Database, 
  Clock, 
  Shield, 
  Copy,
  Server,
  FileWarning,
  Play
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import './App.css';

interface UploadedFile {
  id: string;
  name: string;
  size: string;
  sizeBytes: number;
  uploadedAt: string;
  isDuplicate: boolean;
  url: string;
}

interface Stats {
  totalFiles: number;
  uniqueFiles: number;
  duplicatesDetected: number;
  totalStorageUsed: string;
  totalStorageBytes: number;
  maxFileSize: string;
  allowedTypes: string[];
  cleanupInterval: string;
  fileMaxAge: string;
}

const API_URL = 'http://localhost:3001';

// Demo mode: Simulate uploads without backend
const DEMO_MODE = true;

// Generate a simple hash for demo duplicate detection
async function generateHash(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function formatBytes(bytes: number, decimals = 2): string {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

function App() {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [fileHashes, setFileHashes] = useState<Map<string, string>>(new Map());
  const [stats, setStats] = useState<Stats | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [demoActive, setDemoActive] = useState(DEMO_MODE);
  const [serverConnected, setServerConnected] = useState(false);

  // Check server connection on mount
  useEffect(() => {
    checkServerConnection();
    const interval = setInterval(checkServerConnection, 10000);
    return () => clearInterval(interval);
  }, []);

  // Update stats when files change
  useEffect(() => {
    updateStats();
  }, [files]);

  const checkServerConnection = async () => {
    try {
      const response = await fetch(`${API_URL}/api/stats`, { 
        method: 'GET',
        signal: AbortSignal.timeout(3000)
      });
      if (response.ok) {
        setServerConnected(true);
        setDemoActive(false);
        const data = await response.json();
        if (data.success) {
          setStats(data.stats);
        }
        fetchFiles();
      }
    } catch {
      setServerConnected(false);
      setDemoActive(true);
    }
  };

  const updateStats = () => {
    const uniqueHashes = new Set(fileHashes.values());
    const duplicateCount = files.filter(f => f.isDuplicate).length;
    const totalBytes = files.reduce((acc, f) => acc + f.sizeBytes, 0);

    setStats({
      totalFiles: files.length,
      uniqueFiles: uniqueHashes.size,
      duplicatesDetected: duplicateCount,
      totalStorageUsed: formatBytes(totalBytes),
      totalStorageBytes: totalBytes,
      maxFileSize: '5 MB',
      allowedTypes: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
      cleanupInterval: '1 hour',
      fileMaxAge: '24 hours',
    });
  };

  const fetchFiles = async () => {
    if (demoActive) return;
    try {
      const response = await fetch(`${API_URL}/api/files`);
      const data = await response.json();
      if (data.success) {
        setFiles(data.files);
      }
    } catch (err) {
      console.error('Failed to fetch files:', err);
    }
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const validateFile = (file: File): string | null => {
    const maxSize = 5 * 1024 * 1024; // 5MB
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
    
    if (file.size > maxSize) {
      return `File "${file.name}" is too large. Maximum size is 5MB.`;
    }
    
    if (!allowedTypes.includes(file.type)) {
      return `File "${file.name}" is not an allowed image type. Only JPG, PNG, GIF, and WEBP are accepted.`;
    }
    
    return null;
  };

  const uploadFile = async (file: File) => {
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      toast.error(validationError);
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setError(null);

    try {
      // Simulate progress
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => Math.min(prev + 15, 90));
      }, 100);

      if (demoActive) {
        // Demo mode: Process locally
        await new Promise(resolve => setTimeout(resolve, 800));
        
        const hash = await generateHash(file);
        const existingFile = Array.from(fileHashes.entries()).find(([_, h]) => h === hash);
        
        const isDuplicate = !!existingFile;
        const objectUrl = URL.createObjectURL(file);
        
        const newFile: UploadedFile = {
          id: crypto.randomUUID(),
          name: file.name,
          size: formatBytes(file.size),
          sizeBytes: file.size,
          uploadedAt: new Date().toISOString(),
          isDuplicate,
          url: objectUrl,
        };

        setFiles(prev => [newFile, ...prev]);
        setFileHashes(prev => new Map(prev).set(newFile.id, hash));
        
        clearInterval(progressInterval);
        setUploadProgress(100);
        
        toast.success(isDuplicate 
          ? 'Duplicate detected! Reusing existing storage.' 
          : 'File uploaded successfully!'
        );
      } else {
        // Real backend mode
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch(`${API_URL}/api/upload`, {
          method: 'POST',
          body: formData,
        });

        clearInterval(progressInterval);
        setUploadProgress(100);

        const data = await response.json();

        if (data.success && data.file) {
          toast.success(data.message);
          await fetchFiles();
        } else {
          const errorMsg = data.error || 'Upload failed';
          setError(errorMsg);
          toast.error(errorMsg);
        }
      }
    } catch (err) {
      const errorMsg = demoActive 
        ? 'Demo mode error. Please try again.' 
        : 'Network error. Please ensure the server is running.';
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setTimeout(() => {
        setIsUploading(false);
        setUploadProgress(0);
      }, 500);
    }
  };

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const droppedFiles = Array.from(e.dataTransfer.files);
    
    for (const file of droppedFiles) {
      await uploadFile(file);
    }
  }, [demoActive]);

  const handleFileInput = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    
    for (const file of selectedFiles) {
      await uploadFile(file);
    }
    
    e.target.value = '';
  }, [demoActive]);

  const deleteFile = async (id: string) => {
    if (demoActive) {
      setFiles(prev => prev.filter(f => f.id !== id));
      setFileHashes(prev => {
        const newMap = new Map(prev);
        newMap.delete(id);
        return newMap;
      });
      toast.success('File deleted successfully');
    } else {
      try {
        const response = await fetch(`${API_URL}/api/files/${id}`, {
          method: 'DELETE',
        });
        const data = await response.json();
        if (data.success) {
          toast.success('File deleted successfully');
          await fetchFiles();
        } else {
          toast.error(data.error || 'Failed to delete file');
        }
      } catch (err) {
        toast.error('Network error while deleting file');
      }
    }
  };

  const triggerCleanup = async () => {
    if (demoActive) {
      // In demo mode, remove files older than 1 minute (for demonstration)
      const oneMinuteAgo = Date.now() - 60000;
      const oldFiles = files.filter(f => new Date(f.uploadedAt).getTime() < oneMinuteAgo);
      
      if (oldFiles.length > 0) {
        setFiles(prev => prev.filter(f => new Date(f.uploadedAt).getTime() >= oneMinuteAgo));
        toast.success(`Cleaned up ${oldFiles.length} old files`);
      } else {
        toast.info('No old files to clean up');
      }
    } else {
      try {
        const response = await fetch(`${API_URL}/api/cleanup`, {
          method: 'POST',
        });
        const data = await response.json();
        if (data.success) {
          toast.success('Cleanup triggered successfully');
          await fetchFiles();
        }
      } catch (err) {
        toast.error('Failed to trigger cleanup');
      }
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <h1 className="text-4xl font-bold text-slate-900 flex items-center justify-center gap-3">
            <Shield className="w-10 h-10 text-emerald-600" />
            Secure File Upload System
          </h1>
          <p className="text-slate-600 max-w-2xl mx-auto">
            A production-ready file upload solution with size limits, type validation, 
            duplicate detection, and automatic cleanup.
          </p>
          
          {/* Demo Mode Badge */}
          <div className="flex justify-center gap-2">
            {!serverConnected && (
              <Badge variant="secondary" className="bg-amber-100 text-amber-700">
                <Play className="w-3 h-3 mr-1" />
                Demo Mode (No Backend)
              </Badge>
            )}
            {serverConnected && (
              <Badge variant="secondary" className="bg-emerald-100 text-emerald-700">
                <CheckCircle className="w-3 h-3 mr-1" />
                Connected to Server
              </Badge>
            )}
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <Alert variant="destructive" className="animate-in fade-in slide-in-from-top-2">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex items-center justify-between">
              {error}
              <Button variant="ghost" size="sm" onClick={() => setError(null)}>
                <X className="h-4 w-4" />
              </Button>
            </AlertDescription>
          </Alert>
        )}

        {/* Stats Cards */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card className="bg-white/80 backdrop-blur stat-card">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="p-3 bg-blue-100 rounded-lg">
                  <Database className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-slate-500">Total Files</p>
                  <p className="text-2xl font-bold">{stats.totalFiles}</p>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white/80 backdrop-blur stat-card">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="p-3 bg-emerald-100 rounded-lg">
                  <Server className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <p className="text-sm text-slate-500">Storage Used</p>
                  <p className="text-2xl font-bold">{stats.totalStorageUsed}</p>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white/80 backdrop-blur stat-card">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="p-3 bg-amber-100 rounded-lg">
                  <Copy className="w-5 h-5 text-amber-600" />
                </div>
                <div>
                  <p className="text-sm text-slate-500">Duplicates</p>
                  <p className="text-2xl font-bold">{stats.duplicatesDetected}</p>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-white/80 backdrop-blur stat-card">
              <CardContent className="p-4 flex items-center gap-3">
                <div className="p-3 bg-purple-100 rounded-lg">
                  <Clock className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <p className="text-sm text-slate-500">Auto-Cleanup</p>
                  <p className="text-lg font-bold">24h</p>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Upload Area */}
          <Card className="bg-white/80 backdrop-blur">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Upload className="w-5 h-5" />
                Upload Files
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Drop Zone */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`
                  relative border-2 border-dashed rounded-xl p-8 text-center transition-all duration-200
                  ${isDragging 
                    ? 'border-emerald-500 bg-emerald-50 scale-[1.02]' 
                    : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50'
                  }
                `}
              >
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.gif,.webp"
                  onChange={handleFileInput}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  multiple
                  disabled={isUploading}
                />
                <FileImage className="w-12 h-12 mx-auto mb-3 text-slate-400" />
                <p className="text-lg font-medium text-slate-700">
                  {isDragging ? 'Drop files here' : 'Drag & drop files here'}
                </p>
                <p className="text-sm text-slate-500 mt-1">
                  or click to browse
                </p>
                <div className="flex flex-wrap justify-center gap-2 mt-4">
                  <Badge variant="secondary">JPG</Badge>
                  <Badge variant="secondary">PNG</Badge>
                  <Badge variant="secondary">GIF</Badge>
                  <Badge variant="secondary">WEBP</Badge>
                </div>
                <p className="text-xs text-slate-400 mt-2">
                  Maximum file size: 5MB
                </p>
              </div>

              {/* Progress Bar */}
              {isUploading && (
                <div className="space-y-2 animate-in fade-in">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Uploading...</span>
                    <span className="text-slate-600">{uploadProgress}%</span>
                  </div>
                  <Progress value={uploadProgress} className="h-2" />
                </div>
              )}

              {/* Security Features */}
              <div className="bg-slate-50 rounded-lg p-4 space-y-2">
                <h4 className="font-medium text-slate-700 flex items-center gap-2">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  Security Features
                </h4>
                <ul className="text-sm text-slate-600 space-y-1">
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-3 h-3 text-emerald-500" />
                    File size limited to 5MB per file
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-3 h-3 text-emerald-500" />
                    Only image files (JPG, PNG, GIF, WEBP) allowed
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-3 h-3 text-emerald-500" />
                    SHA-256 hash-based duplicate detection
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-3 h-3 text-emerald-500" />
                    Automatic cleanup of files older than 24 hours
                  </li>
                </ul>
              </div>

              {/* Demo Mode Notice */}
              {!serverConnected && (
                <Alert className="bg-amber-50 border-amber-200">
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                  <AlertDescription className="text-amber-700 text-sm">
                    Running in demo mode. Files are stored in memory and will be lost on page refresh. 
                    Start the backend server for persistent storage.
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>

          {/* File List */}
          <Card className="bg-white/80 backdrop-blur">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Database className="w-5 h-5" />
                Uploaded Files
              </CardTitle>
              <div className="flex gap-2">
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={triggerCleanup}
                  className="text-xs"
                  disabled={files.length === 0}
                >
                  <Clock className="w-3 h-3 mr-1" />
                  Run Cleanup
                </Button>
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => { 
                    if (!demoActive) fetchFiles(); 
                    else updateStats();
                  }}
                  className="text-xs"
                >
                  Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[400px] pr-4 custom-scrollbar">
                {files.length === 0 ? (
                  <div className="text-center py-12 text-slate-400">
                    <FileImage className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>No files uploaded yet</p>
                    <p className="text-sm">Upload some images to see them here</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {files.map((file) => (
                      <div
                        key={file.id}
                        className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors group file-item"
                      >
                        <div className="w-10 h-10 bg-slate-200 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden">
                          {file.url ? (
                            <img 
                              src={file.url} 
                              alt={file.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileImage className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-slate-700 truncate flex items-center gap-2">
                            {file.name}
                            {file.isDuplicate && (
                              <Badge variant="secondary" className="text-xs bg-amber-100 text-amber-700">
                                <Copy className="w-3 h-3 mr-1" />
                                Duplicate
                              </Badge>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">
                            {file.size} • {formatDate(file.uploadedAt)}
                          </p>
                        </div>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteFile(file.id)}
                          className="delete-btn text-red-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </CardContent>
          </Card>
        </div>

        {/* System Status */}
        <Card className="bg-white/80 backdrop-blur">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Server className="w-5 h-5" />
              System Configuration
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-emerald-100 rounded-lg">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                </div>
                <div>
                  <p className="font-medium text-slate-700">Size Limits</p>
                  <p className="text-slate-500">Maximum 5MB per file</p>
                  <p className="text-slate-400 text-xs">Prevents server disk exhaustion</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 bg-blue-100 rounded-lg">
                  <FileWarning className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <p className="font-medium text-slate-700">Type Validation</p>
                  <p className="text-slate-500">JPG, PNG, GIF, WEBP only</p>
                  <p className="text-slate-400 text-xs">Blocks malicious file uploads</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="p-2 bg-purple-100 rounded-lg">
                  <Clock className="w-4 h-4 text-purple-600" />
                </div>
                <div>
                  <p className="font-medium text-slate-700">Auto-Cleanup</p>
                  <p className="text-slate-500">Every hour, 24h max age</p>
                  <p className="text-slate-400 text-xs">Automatic disk space management</p>
                </div>
              </div>
            </div>

            <Separator className="my-4" />

            <div className="flex items-center justify-between text-sm text-slate-500">
              <p>
                {serverConnected 
                  ? 'Server connected on port 3001' 
                  : 'Demo mode - Start server with: node server.js'
                }
              </p>
              <p>Last updated: {new Date().toLocaleTimeString()}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default App;
