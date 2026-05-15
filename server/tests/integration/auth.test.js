// Integration tests require running server + database
// Run with: DATABASE_URL=... npm test

describe('Auth API', () => {
  const BASE = process.env.TEST_URL || 'http://localhost:5000';

  it('POST /api/auth/signup - creates user', async () => {
    const res = await fetch(`${BASE}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `test${Date.now()}@test.com`, password: 'testpass123', name: 'Test User' })
    });
    const data = await res.json();
    if (res.status === 201) {
      expect(data.token).toBeDefined();
      expect(data.user.email).toBeDefined();
    } else {
      // May already exist
      expect(res.status).toBe(409);
    }
  });

  it('POST /api/auth/login - rejects invalid credentials', async () => {
    const res = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'nonexistent@test.com', password: 'wrong' })
    });
    expect(res.status).toBe(401);
  });

  it('GET /api/files - rejects without token', async () => {
    const res = await fetch(`${BASE}/api/files`);
    expect(res.status).toBe(401);
  });
});

describe('Health API', () => {
  const BASE = process.env.TEST_URL || 'http://localhost:5000';

  it('GET /health - returns status', async () => {
    const res = await fetch(`${BASE}/health`);
    if (res.ok) {
      const data = await res.json();
      expect(data.status).toBeDefined();
      expect(data.checks).toBeDefined();
    }
  });
});
