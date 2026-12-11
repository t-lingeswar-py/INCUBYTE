import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { authenticate, requireRole } from '../src/middleware/auth.middleware';

const secret = 'test-secret-with-enough-randomness';

function createTestApp(middleware: express.RequestHandler[]) {
  const app = express();
  app.get('/protected', ...middleware, (req, res) => {
    res.json({ auth: req.auth });
  });
  return app;
}

describe('authentication middleware', () => {
  it('accepts a valid token and attaches only its verified identity', async () => {
    const token = jwt.sign({ role: 'USER', arbitrary: 'ignored' }, secret, {
      subject: 'user-1',
      expiresIn: '1h',
    });
    const response = await request(createTestApp([authenticate(secret)]))
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.auth).toEqual({ userId: 'user-1', role: 'USER' });
  });

  it('rejects missing and expired tokens with the standard unauthorized error', async () => {
    const app = createTestApp([authenticate(secret)]);
    const expiredToken = jwt.sign({ role: 'USER' }, secret, {
      subject: 'user-1',
      expiresIn: '-1s',
    });

    await request(app)
      .get('/protected')
      .expect(401)
      .expect(({ body }) => expect(body.error.code).toBe('UNAUTHORIZED'));
    await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401)
      .expect(({ body }) => expect(body.error.code).toBe('UNAUTHORIZED'));
  });

  it('forbids authenticated users who do not have the required role', async () => {
    const token = jwt.sign({ role: 'USER' }, secret, { subject: 'user-1' });
    const response = await request(createTestApp([authenticate(secret), requireRole('ADMIN')]))
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});
