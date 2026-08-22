/**
 * Configuration for AI Hacker Academy
 */

export const config = {
  // Server settings
  port: process.env.PORT || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Security settings
  security: {
    requireAuthorization: process.env.REQUIRE_AUTH !== 'false',
    maxExecutionTime: parseInt(process.env.MAX_EXEC_TIME) || 300000, // 5 minutes
    allowedNetworks: (process.env.ALLOWED_NETWORKS || '').split(','),
    blockedCommands: [
      'rm -rf /',
      'mkfs',
      'dd if=/dev/zero',
      '> /dev/sda',
      ':(){ :|:& };:',
      'chmod 777 /',
      'chown root',
      'sudo',
      'su -'
    ],
    sandbox: {
      enabled: true,
      image: 'ai-hacker-sandbox:latest',
      memory: '512m',
      cpus: '0.5',
      network: 'none',
      readOnlyRoot: true
    }
  },
  
  // AI Provider configurations
  ai: {
    openai: {
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL || 'gpt-4o',
      codexModel: process.env.CODEX_MODEL || 'codex-latest'
    },
    anthropic: {
      apiKey: process.env.ANTHROPIC_API_KEY,
      model: process.env.CLAUDE_MODEL || 'claude-3-5-sonnet-20241022'
    },
    pentestgpt: {
      enabled: process.env.PENTESTGPT_ENABLED === 'true',
      endpoint: process.env.PENTESTGPT_ENDPOINT,
      apiKey: process.env.PENTESTGPT_API_KEY
    }
  },
  
  // Tool configurations
  tools: {
    nmap: {
      path: '/usr/bin/nmap',
      maxHosts: 100,
      allowedScans: ['-sV', '-sC', '-O', '-A', '-p']
    },
    nuclei: {
      path: '/usr/local/bin/nuclei',
      templatesPath: '/root/nuclei-templates',
      maxSeverity: 'critical'
    },
    bbot: {
      path: '/usr/local/bin/bbot',
      maxModules: 10
    },
    shodan: {
      apiKey: process.env.SHODAN_API_KEY,
      maxResults: 100
    }
  },
  
  // MCP Server config
  mcp: {
    enabled: true,
    port: 3001,
    tools: [
      'nmap', 'nuclei', 'bbot', 'shodan', 'maltego',
      'spiderfoot', 'sherlock', 'recon-ng', 'cloudfox',
      'evilginx', 'caido', 'bloodhound', 'cyberchef'
    ]
  },
  
  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: process.env.LOG_FILE || './logs/app.log'
  }
};

export default config;