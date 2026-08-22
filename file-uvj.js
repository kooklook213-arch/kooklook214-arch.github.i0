/**
 * Docker Sandbox - Isolated execution environment
 */

import Docker from 'dockerode';
import { logger } from '../utils/logger.js';
import { config } from '../config.js';

class DockerSandbox {
  constructor() {
    this.docker = new Docker({ socketPath: '/var/run/docker.sock' });
    this.activeContainers = new Map();
  }

  async createSandbox(sessionId, options = {}) {
    const containerConfig = {
      Image: config.security.sandbox.image,
      name: `sandbox-${sessionId}`,
      HostConfig: {
        Memory: options.memory || config.security.sandbox.memory,
        CpuQuota: parseInt(options.cpus || config.security.sandbox.cpus) * 100000,
        NetworkMode: options.network || config.security.sandbox.network,
        ReadonlyRootfs: config.security.sandbox.readOnlyRoot,
        SecurityOpt: ['no-new-privileges:true'],
        CapDrop: ['ALL'],
        CapAdd: ['NET_RAW', 'NET_BIND_SERVICE'],
        Tmpfs: {
          '/tmp': 'rw,noexec,nosuid,size=100m'
        }
      },
      Env: [
        `SESSION_ID=${sessionId}`,
        'TERM=xterm-256color',
        'HOME=/home/sandbox'
      ],
      WorkingDir: '/home/sandbox',
      Cmd: ['/bin/bash'],
      Tty: true,
      OpenStdin: true
    };

    try {
      const container = await this.docker.createContainer(containerConfig);
      await container.start();
      
      this.activeContainers.set(sessionId, {
        container,
        createdAt: new Date(),
        execs: []
      });
      
      logger.info(`Sandbox created for session: ${sessionId}`);
      return { success: true, containerId: container.id };
    } catch (error) {
      logger.error('Failed to create sandbox:', error);
      throw error;
    }
  }

  async executeCommand(sessionId, command, timeout = 30000) {
    const sandbox = this.activeContainers.get(sessionId);
    if (!sandbox) {
      throw new Error('Sandbox not found');
    }

    const execConfig = {
      Cmd: ['/bin/bash', '-c', command],
      AttachStdout: true,
      AttachStderr: true,
      Tty: false
    };

    try {
      const exec = await sandbox.container.exec(execConfig);
      const stream = await exec.start({ hijack: true, stdin: false });
      
      return new Promise((resolve, reject) => {
        let output = '';
        let timeoutId;

        stream.on('data', (chunk) => {
          // Docker multiplexed stream - first byte is stream type
          const streamType = chunk[0];
          const data = chunk.slice(8).toString();
          output += data;
        });

        stream.on('end', () => {
          clearTimeout(timeoutId);
          resolve({
            success: true,
            output: output.trim(),
            timestamp: new Date().toISOString()
          });
        });

        stream.on('error', (err) => {
          clearTimeout(timeoutId);
          reject(err);
        });

        timeoutId = setTimeout(() => {
          stream.destroy();
          resolve({
            success: false,
            output: output.trim(),
            error: 'Execution timeout',
            timestamp: new Date().toISOString()
          });
        }, timeout);
      });
    } catch (error) {
      logger.error('Command execution failed:', error);
      throw error;
    }
  }

  async destroySandbox(sessionId) {
    const sandbox = this.activeContainers.get(sessionId);
    if (!sandbox) return;

    try {
      await sandbox.container.stop({ t: 10 });
      await sandbox.container.remove({ force: true });
      this.activeContainers.delete(sessionId);
      logger.info(`Sandbox destroyed: ${sessionId}`);
    } catch (error) {
      logger.error('Failed to destroy sandbox:', error);
    }
  }

  async cleanup() {
    logger.info('Cleaning up all sandboxes...');
    for (const [sessionId] of this.activeContainers) {
      await this.destroySandbox(sessionId);
    }
  }
}

export const dockerSandbox = new DockerSandbox();