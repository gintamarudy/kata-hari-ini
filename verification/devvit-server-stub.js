import { createServer as nodeCreateServer } from 'node:http';
const store = new Map();
export const context = { postId: 't3_testpost', subredditName: 'testsub', userId: 'u-test-1', username: 'testuser' };
export const redis = {
  get: async (key) => store.get(key) ?? null,
  set: async (key, value) => { store.set(key, value); },
};
export const reddit = {
  getCurrentUsername: async () => 'testuser',
  submitCustomPost: async (opts) => ({ id: 't3_newpost', ...opts }),
};
export const createServer = (...args) => nodeCreateServer(...args);
export const getServerPort = () => 3456;
