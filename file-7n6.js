import { create } from 'zustand';

export const useAgentStore = create((set) => ({
  currentAgent: localStorage.getItem('ai-hacker-agent') || null,
  token: localStorage.getItem('ai-hacker-token') || null,
  
  setAgent: (agent) => {
    localStorage.setItem('ai-hacker-agent', agent);
    set({ currentAgent: agent });
  },
  
  setToken: (token) => {
    localStorage.setItem('ai-hacker-token', token);
    set({ token });
  },
  
  clearAuth: () => {
    localStorage.removeItem('ai-hacker-token');
    localStorage.removeItem('ai-hacker-agent');
    set({ token: null, currentAgent: null });
  }
}));