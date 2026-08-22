/**
 * OpenAI Codex Agent Integration
 */

import OpenAI from 'openai';
import { logger } from '../utils/logger.js';
import { config } from '../config.js';

class CodexAgent {
  constructor() {
    this.client = new OpenAI({
      apiKey: config.ai.openai.apiKey
    });
    this.model = config.ai.openai.codexModel;
  }

  async execute(task, context = {}) {
    logger.info(`Codex Agent executing task: ${task.type}`);
    
    try {
      const messages = [
        {
          role: 'system',
          content: `You are Codex, an AI coding agent for authorized security testing.
Task: ${task.description}
Target: ${context.target || 'N/A'}
Scope: ${context.scope || 'N/A'}

Rules:
1. Only execute commands within authorized scope
2. Prefer read-only operations first
3. Validate all inputs before execution
4. Report findings clearly with evidence
5. Suggest defensive mitigations

Available tools: nmap, nuclei, bbot, shodan, curl, python3, bash`
        },
        {
          role: 'user',
          content: task.prompt
        }
      ];

      const response = await this.client.chat.completions.create({
        model: this.model,
        messages,
        tools: this.getTools(),
        tool_choice: 'auto',
        max_tokens: 4000
      });

      const result = await this.processResponse(response, context);
      
      return {
        success: true,
        agent: 'codex',
        result,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      logger.error('Codex agent error:', error);
      return {
        success: false,
        agent: 'codex',
        error: error.message
      };
    }
  }

  getTools() {
    return [
      {
        type: 'function',
        function: {
          name: 'execute_command',
          description: 'Execute a shell command in sandboxed environment',
          parameters: {
            type: 'object',
            properties: {
              command: {
                type: 'string',
                description: 'Command to execute'
              },
              timeout: {
                type: 'number',
                description: 'Timeout in milliseconds',
                default: 30000
              }
            },
            required: ['command']
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'read_file',
          description: 'Read file contents',
          parameters: {
            type: 'object',
            properties: {
              path: {
                type: 'string',
                description: 'File path'
              }
            },
            required: ['path']
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'write_file',
          description: 'Write content to file',
          parameters: {
            type: 'object',
            properties: {
              path: { type: 'string' },
              content: { type: 'string' }
            },
            required: ['path', 'content']
          }
        }
      }
    ];
  }

  async processResponse(response, context) {
    const message = response.choices[0].message;
    
    if (message.tool_calls) {
      const results = [];
      
      for (const toolCall of message.tool_calls) {
        const result = await this.executeToolCall(toolCall, context);
        results.push({
          tool: toolCall.function.name,
          result
        });
      }
      
      return {
        content: message.content,
        toolCalls: results
      };
    }
    
    return {
      content: message.content
    };
  }

  async executeToolCall(toolCall, context) {
    const { name, arguments: args } = toolCall.function;
    const parsedArgs = JSON.parse(args);
    
    // Route to appropriate handler
    switch (name) {
      case 'execute_command':
        return await context.sandbox.execute(parsedArgs.command);
      case 'read_file':
        return await context.sandbox.readFile(parsedArgs.path);
      case 'write_file':
        return await context.sandbox.writeFile(parsedArgs.path, parsedArgs.content);
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }
}

export const codexAgent = new CodexAgent();