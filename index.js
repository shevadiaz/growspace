import express from 'express';
import app from './server/index.js';

if (typeof express !== 'function' || typeof app !== 'function' || typeof app.use !== 'function') {
  throw new TypeError('Expected an Express application.');
}

export default app;
