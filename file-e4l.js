/**
 * API Routes
 */

import { securityGate } from '../sandbox/security-gate.js';
import { dockerSandbox } from '../sandbox/docker-sandbox.js';
import { mcpServer } from '../mcp/mcp-server.js';
import { codexAgent } from '../agents/codex-agent.js';
import { claudeAgent } from '../agents/claude-agent.js';
import { logger } from '../utils/logger.js';

export function setupRoutes(app) {
  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Authorization endpoint
  app.post('/api/auth/authorize', (req, res) => {
    const { target, scope, duration } = req.body;
    
    if (!target || !scope) {
      return res.status(400).json({ error: 'Target and scope required' });
    }
    
    const session = securityGate.createAuthorization(
      target,
      scope,
      duration
    );
    
    res.json({
      success: true,
      token: session.token,
      expiresAt: session.expiresAt,
      message: `Authorization granted for ${target} (${scope})`
    });
  });

  // Create sandbox
  app.post('/api/sandbox/create', async (req, res) => {
    try {
      const sessionId = req.session?.token || `anon-${Date.now()}`;
      const result = await dockerSandbox.createSandbox(sessionId, req.body.options);
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Execute command in sandbox
  app.post('/api/sandbox/execute', async (req, res) => {
    try {
      const { sessionId, command, timeout } = req.body;
      
      if (!sessionId || !command) {
        return res.status(400).json({ error: 'Session ID and command required' });
      }
      
      const result = await dockerSandbox.executeCommand(sessionId, command, timeout);
      
      securityGate.logExecution(req.id, command, result, req.session);
      
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // MCP Tools
  app.get('/api/mcp/tools', (req, res) => {
    res.json(mcpServer.getToolsList());
  });

  app.post('/api/mcp/execute', async (req, res) => {
    try {
      const { tool, parameters } = req.body;
      const context = {
        sessionId: req.session?.token,
        authorized: !!req.session
      };
      
      const result = await mcpServer.executeTool(tool, parameters, context);
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // AI Agents
  app.post('/api/agent/codex', async (req, res) => {
    try {
      const { task, context } = req.body;
      const result = await codexAgent.execute(task, {
        ...context,
        authorized: !!req.session,
        sandbox: dockerSandbox
      });
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post('/api/agent/claude', async (req, res) => {
    try {
      const { task, context } = req.body;
      const result = await claudeAgent.execute(task, {
        ...context,
        authorized: !!req.session
      });
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Audit logs
  app.get('/api/audit/logs', (req, res) => {
    const logs = securityGate.getAuditLogs({
      user: req.query.user,
      from: req.query.from,
      to: req.query.to
    });
    res.json(logs);
  });

  // Cleanup sandbox
  app.delete('/api/sandbox/:sessionId', async (req, res) => {
    try {
      await dockerSandbox.destroySandbox(req.params.sessionId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });
}