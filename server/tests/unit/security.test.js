const { validateMime, sanitizeFilename, validatePath, BLOCKED_EXTENSIONS } = require('../../src/middleware/security');

describe('validateMime', () => {
  it('blocks dangerous extensions', () => {
    const result = validateMime({ originalname: 'virus.exe', mimetype: 'application/octet-stream' });
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('.exe');
  });

  it('allows safe files', () => {
    const result = validateMime({ originalname: 'photo.jpg', mimetype: 'image/jpeg' });
    expect(result.valid).toBe(true);
  });

  it('blocks all dangerous extensions', () => {
    for (const ext of BLOCKED_EXTENSIONS) {
      const result = validateMime({ originalname: `file${ext}`, mimetype: 'application/octet-stream' });
      expect(result.valid).toBe(false);
    }
  });
});

describe('sanitizeFilename', () => {
  it('removes special characters', () => {
    expect(sanitizeFilename('file<>:"|?*.txt')).not.toMatch(/[<>:"|?*]/);
  });

  it('prevents leading dots', () => {
    expect(sanitizeFilename('.htaccess')).not.toMatch(/^\./);
  });
});

describe('validatePath', () => {
  it('rejects traversal', () => {
    expect(validatePath('../../../etc/passwd')).toBe(false);
  });

  it('accepts normal paths', () => {
    expect(validatePath('user/folder/file.txt')).toBe(true);
  });
});
