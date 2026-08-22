/**
 * Anthropic Claude Agent Integration
 */

import Anthropic from '@anthropic-ai/sdk';
import { logger } from '../utils/logger.js';
import { config } from '../config.js';

class ClaudeAgent {
  constructor() {
    this.client = new Anthropic({
      apiKey: config.ai.anthropic.apiKey
    });
    this.model = config.ai.anthropic.model;
  }

  async execute(task, context = {}) {
    logger.info(`Claude Agent executing task: ${task.type}`);
    
    try {
      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 4096,
        system: `You are Claude Code, an AI security assistant for authorized penetration testing.
You have access to a sandboxed terminal environment with security tools installed.

Current Context:
- Target: ${context.target || 'Not specified'}
- Phase: ${context.phase || 'recon'}
- Authorization: ${context.authorized ? 'VERIFIED' : 'PENDING'}

You can use these tools:
- bash: Execute shell commands
- str_replace_editor: View and edit files
- nmap: Network scanning
- nuclei: Vulnerability scanning
- bbot: OSINT and subdomain enumeration

Always confirm dangerous operations and provide clear explanations.`,
        messages: [
          {
            role: 'user',
            content: task.prompt
          }
        ],
        tools: [
          {
            name: 'bash',
            description: 'Execute bash commands in sandbox',
            input_schema: {
              type: 'object',
              properties: {
                command: { type: 'string' },
                restart: { type: 'boolean' }
              },
              required: ['command']
            }
          },
          {
            name: 'str_replace_editor',
            description: 'View and edit files',
            input_schema: {
              type: 'object',
              properties: {
                command: { 
                  type: 'string',
                  enum: ['view', 'create', 'str_replace']
                },
                path: { type: 'string' },
                old_str: { type: 'string' },
                new_str: { type: 'string' }
              },
              required: ['command', 'path']
            }
          }
        ]
      });

      return {
        success: true,
        agent: 'claude',
        result: {
          content: response.content,
          usage: response.usage
        },
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      logger.error('Claude agent error:', error);
      return {
        success: false,
        agent: 'claude',
        error: error.message
      };
    }
  }
}

export const claudeAgent = new ClaudeAgent();