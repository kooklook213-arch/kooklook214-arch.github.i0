/**
 * AI Hacker Academy - Main Application
 * Secure backend for AI-powered penetration testing
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import dotenv from 'config';
import { logger } from './utils/logger.js';
import { securityGate } from './sandbox/security-gate.js';
import { setupRoutes } from './api/routes.js';
import { setupWebSocket } from './api/websocket.js';

// Load environment variables
dotenv.config();

const app = express();
const server = createServer(app);

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      connectSrc: ["'self'", "ws:", "wss:"],
    },
  },
}));

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: { error: 'Too many requests, please try again later.' }
});
app.use(limiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Security gate - validates all requests
app.use(securityGate);

// API routes
setupRoutes(app);

// WebSocket for real-time terminal
const wss = new WebSocketServer({ server, path: '/ws' });
setupWebSocket(wss);

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    features: ['codex', 'claude', 'pentestgpt', 'sandbox', 'mcp']
  });
});

// Error handling
app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    requestId: req.id
  });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  logger.info(`🚀 AI Hacker Academy server running on port ${PORT}`);
  logger.info(`🔒 Security gate: ENABLED`);
  logger.info(`🤖 AI Agents: Codex, Claude, PentestGPT ready`);
  logger.info(`📦 MCP Server: 150+ tools available`);
});

export { app, server };