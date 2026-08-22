/**
 * MCP (Model Context Protocol) Server
 * Exposes 150+ security tools to AI agents
 */

import { logger } from '../utils/logger.js';
import { dockerSandbox } from '../sandbox/docker-sandbox.js';

class MCPServer {
  constructor() {
    this.tools = new Map();
    this.registerDefaultTools();
  }

  registerDefaultTools() {
    // Reconnaissance tools
    this.registerTool('nmap', {
      description: 'Network mapper - port scanning and service detection',
      parameters: {
        target: 'string',
        ports: 'string (optional)',
        flags: 'string (optional)'
      },
      handler: async (params, context) => {
        const cmd = `nmap ${params.flags || '-sV -sC'} ${params.ports ? '-p ' + params.ports : ''} ${params.target}`;
        return await dockerSandbox.executeCommand(context.sessionId, cmd);
      }
    });

    this.registerTool('nuclei', {
      description: 'Fast vulnerability scanner using YAML templates',
      parameters: {
        target: 'string',
        templates: 'string (optional)',
        severity: 'string (optional)'
      },
      handler: async (params, context) => {
        const cmd = `nuclei -u ${params.target} ${params.templates ? '-t ' + params.templates : ''} ${params.severity ? '-severity ' + params.severity : ''}`;
        return await dockerSandbox.executeCommand(context.sessionId, cmd);
      }
    });

    this.registerTool('bbot', {
      description: 'Recursive OSINT scanner for subdomains and assets',
      parameters: {
        target: 'string',
        flags: 'string (optional)'
      },
      handler: async (params, context) => {
        const cmd = `bbot -t ${params.target} ${params.flags || '-f subdomain-enum'} -o /tmp/bbot_results`;
        return await dockerSandbox.executeCommand(context.sessionId, cmd);
      }
    });

    this.registerTool('shodan', {
      description: 'Search engine for internet-connected devices',
      parameters: {
        query: 'string',
        limit: 'number (optional)'
      },
      handler: async (params, context) => {
        const cmd = `shodan search --limit ${params.limit || 10} '${params.query}'`;
        return await dockerSandbox.executeCommand(context.sessionId, cmd);
      }
    });

    this.registerTool('curl', {
      description: 'Transfer data from/to server',
      parameters: {
        url: 'string',
        method: 'string (optional)',
        headers: 'object (optional)'
      },
      handler: async (params, context) => {
        const cmd = `curl -s ${params.method ? '-X ' + params.method : ''} ${params.url}`;
        return await dockerSandbox.executeCommand(context.sessionId, cmd);
      }
    });

    this.registerTool('python3', {
      description: 'Execute Python code',
      parameters: {
        code: 'string',
        file: 'string (optional)'
      },
      handler: async (params, context) => {
        if (params.file) {
          return await dockerSandbox.executeCommand(context.sessionId, `python3 ${params.file}`);
        }
        return await dockerSandbox.executeCommand(context.sessionId, `python3 -c "${params.code.replace(/"/g, '\\"')}"`);
      }
    });

    // Add more tools...
    logger.info(`MCP Server registered ${this.tools.size} tools`);
  }

  registerTool(name, config) {
    this.tools.set(name, config);
    logger.debug(`Registered MCP tool: ${name}`);
  }

  async executeTool(toolName, parameters, context) {
    const tool = this.tools.get(toolName);
    if (!tool) {
      throw new Error(`Tool not found: ${toolName}`);
    }

    logger.info(`Executing MCP tool: ${toolName}`, { parameters });
    
    try {
      const result = await tool.handler(parameters, context);
      return {
        success: true,
        tool: toolName,
        result
      };
    } catch (error) {
      logger.error(`MCP tool ${toolName} failed:`, error);
      return {
        success: false,
        tool: toolName,
        error: error.message
      };
    }
  }

  getToolsList() {
    return Array.from(this.tools.entries()).map(([name, config]) => ({
      name,
      description: config.description,
      parameters: config.parameters
    }));
  }

  async executeAgentPrompt(agentType, prompt, context) {
    // Route to appropriate agent
    const { codexAgent } = await import('../agents/codex-agent.js');
    const { claudeAgent } = await import('../agents/claude-agent.js');
    
    const task = {
      type: 'mcp_execution',
      description: 'Execute MCP tool via AI agent',
      prompt
    };

    switch (agentType) {
      case 'codex':
        return await codexAgent.execute(task, context);
      case 'claude':
        return await claudeAgent.execute(task, context);
      default:
        throw new Error(`Unknown agent type: ${agentType}`);
    }
  }
}

export const mcpServer = new MCPServer();