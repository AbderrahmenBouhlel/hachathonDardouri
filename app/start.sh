#!/bin/bash

# Secure File Upload System - Startup Script

echo "=========================================="
echo "  Secure File Upload System"
echo "=========================================="
echo ""

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install
fi

# Create uploads directory if it doesn't exist
if [ ! -d "uploads" ]; then
    echo "Creating uploads directory..."
    mkdir -p uploads
fi

echo ""
echo "Starting services..."
echo ""

# Start the backend server in the background
echo "[1/2] Starting backend server on port 3001..."
node server.js &
SERVER_PID=$!

# Wait for server to start
sleep 2

# Check if server started successfully
if ! kill -0 $SERVER_PID 2>/dev/null; then
    echo "Error: Failed to start backend server"
    exit 1
fi

echo "✓ Backend server running (PID: $SERVER_PID)"
echo ""

# Build the frontend
echo "[2/2] Building frontend..."
npm run build

if [ $? -ne 0 ]; then
    echo "Error: Frontend build failed"
    kill $SERVER_PID
    exit 1
fi

echo "✓ Frontend built successfully"
echo ""
echo "=========================================="
echo "  System Ready!"
echo "=========================================="
echo ""
echo "Backend API: http://localhost:3001"
echo "Frontend:    http://localhost:4173 (after running 'npm run preview')"
echo ""
echo "Press Ctrl+C to stop the server"
echo ""

# Keep script running
wait $SERVER_PID
