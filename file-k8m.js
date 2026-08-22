/**
 * Security Gate - Validates all incoming requests
 * Ensures explicit authorization and safe execution
 */

import { logger } from '../utils/logger.js';
import { config } from '../config.js';

class SecurityGate {
  constructor() {
    this.authorizedSessions = new Map();
    this.executionLogs = [];
  }

  middleware = async (req, res, next) => {
    // Add request ID
    req.id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    // Log all requests
    logger.info(`[${req.id}] ${req.method} ${req.path} from ${req.ip}`);
    
    // Check for authorization header on sensitive endpoints
    if (this.requiresAuthorization(req.path)) {
      const authHeader = req.headers.authorization;
      
      if (!authHeader) {
        return res.status(401).json({
          error: 'Authorization required',
          message: 'Explicit authorization required for this operation. Include Authorization header with valid token.',
          requestId: req.id
        });
      }
      
      const token = authHeader.replace('Bearer ', '');
      const session = this.validateSession(token);
      
      if (!session) {
        return res.status(403).json({
          error: 'Invalid or expired session',
          message: 'Please re-authorize this operation',
          requestId: req.id
        });
      }
      
      req.session = session;
    }
    
    // Validate request body for command injection
    if (req.body && (req.body.command || req.body.code)) {
      const validation = this.validateCommand(
        req.body.command || req.body.code
      );
      
      if (!validation.valid) {
        logger.warn(`[${req.id}] Blocked dangerous command: ${validation.reason}`);
        return res.status(400).json({
          error: 'Command validation failed',
          message: validation.reason,
          requestId: req.id
        });
      }
    }
    
    // Add security context to request
    req.securityContext = {
      timestamp: new Date().toISOString(),
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      authorized: !!req.session
    };
    
    next();
  };

  requiresAuthorization(path) {
    const sensitivePaths = [
      '/api/execute',
      '/api/agent/run',
      '/api/tools/nmap',
      '/api/tools/nuclei',
      '/api/sandbox/create',
      '/ws/terminal'
    ];
    return sensitivePaths.some(p => path.startsWith(p));
  }

  validateSession(token) {
    const session = this.authorizedSessions.get(token);
    if (!session) return null;
    
    // Check expiration
    if (new Date() > session.expiresAt) {
      this.authorizedSessions.delete(token);
      return null;
    }
    
    return session;
  }

  createAuthorization(target, scope, duration = 3600000) {
    const token = `auth_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const session = {
      token,
      target,
      scope,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + duration),
      status: 'active'
    };
    
    this.authorizedSessions.set(token, session);
    
    logger.info(`Authorization created for target: ${target}, scope: ${scope}`);
    
    return session;
  }

  validateCommand(command) {
    if (!command || typeof command !== 'string') {
      return { valid: false, reason: 'Invalid command format' };
    }
    
    // Check for blocked commands
    const lowerCmd = command.toLowerCase();
    for (const blocked of config.security.blockedCommands) {
      if (lowerCmd.includes(blocked.toLowerCase())) {
        return { 
          valid: false, 
          reason: `Command contains blocked pattern: ${blocked}` 
        };
      }
    }
    
    // Check for shell injection patterns
    const dangerousPatterns = [
      /;\s*rm\s+/,
      /\|\s*sh\s*/,
      /`\s*rm\s+/,
      /\$\(.*rm/,
      /&&\s*sudo/,
      />\s*\/dev\/[sh]d[a-z]/
    ];
    
    for (const pattern of dangerousPatterns) {
      if (pattern.test(command)) {
        return { 
          valid: false, 
          reason: 'Potential shell injection detected' 
        };
      }
    }
    
    return { valid: true };
  }

  logExecution(requestId, command, result, user) {
    this.executionLogs.push({
      requestId,
      timestamp: new Date().toISOString(),
      command,
      result: result.success ? 'success' : 'failure',
      output: result.output?.substring(0, 1000), // Truncate
      user: user?.id || 'anonymous'
    });
    
    // Keep only last 10000 logs
    if (this.executionLogs.length > 10000) {
      this.executionLogs.shift();
    }
  }

  getAuditLogs(filters = {}) {
    let logs = [...this.executionLogs];
    
    if (filters.user) {
      logs = logs.filter(l => l.user === filters.user);
    }
    if (filters.from) {
      logs = logs.filter(l => new Date(l.timestamp) >= new Date(filters.from));
    }
    if (filters.to) {
      logs = logs.filter(l => new Date(l.timestamp) <= new Date(filters.to));
    }
    
    return logs.reverse(); // Newest first
  }
}

export const securityGate = new SecurityGate();