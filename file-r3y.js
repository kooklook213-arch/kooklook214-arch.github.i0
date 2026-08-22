/**
 * WebSocket Handler for Real-time Terminal
 */

import { logger } from '../utils/logger.js';
import { dockerSandbox } from '../sandbox/docker-sandbox.js';
import { securityGate } from '../sandbox/security-gate.js';

export function setupWebSocket(wss) {
  wss.on('connection', (ws, req) => {
    logger.info('WebSocket connection established');
    
    let sessionId = null;
    let authorized = false;

    ws.on('message', async (message) => {
      try {
        const data = JSON.parse(message);
        
        switch (data.type) {
          case 'auth':
            // Validate authorization
            const session = securityGate.validateSession(data.token);
            if (session) {
              authorized = true;
              sessionId = data.token;
              ws.send(JSON.stringify({
                type: 'auth',
                status: 'success',
                message: 'Authorized'
              }));
            } else {
              ws.send(JSON.stringify({
                type: 'auth',
                status: 'error',
                message: 'Invalid or expired token'
              }));
            }
            break;

          case 'create_sandbox':
            if (!authorized) {
              ws.send(JSON.stringify({ type: 'error', message: 'Not authorized' }));
              return;
            }
            const result = await dockerSandbox.createSandbox(sessionId);
            ws.send(JSON.stringify({
              type: 'sandbox_created',
              data: result
            }));
            break;

          case 'execute':
            if (!authorized || !sessionId) {
              ws.send(JSON.stringify({ type: 'error', message: 'Not authorized' }));
              return;
            }
            
            // Validate command
            const validation = securityGate.validateCommand(data.command);
            if (!validation.valid) {
              ws.send(JSON.stringify({
                type: 'error',
                message: validation.reason
              }));
              return;
            }
            
            // Stream output
            ws.send(JSON.stringify({
              type: 'output',
              data: `$ ${data.command}\n`
            }));
            
            const execResult = await dockerSandbox.executeCommand(
              sessionId,
              data.command,
              data.timeout || 30000
            );
            
            ws.send(JSON.stringify({
              type: 'output',
              data: execResult.output + '\n'
            }));
            
            ws.send(JSON.stringify({
              type: 'prompt',
              data: '$ '
            }));
            break;

          case 'resize':
            // Handle terminal resize
            break;

          default:
            ws.send(JSON.stringify({
              type: 'error',
              message: 'Unknown message type'
            }));
        }
      } catch (error) {
        logger.error('WebSocket error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: error.message
        }));
      }
    });

    ws.on('close', () => {
      logger.info('WebSocket connection closed');
      if (sessionId) {
        dockerSandbox.destroySandbox(sessionId).catch(console.error);
      }
    });
  });
}