const { sanitizePath, sanitizeFilename } = require('../../src/storage/utils/sanitizePath');
const { generateStorageKey, generateTempKey } = require('../../src/storage/utils/generateStorageKey');

describe('sanitizePath', () => {
  it('blocks path traversal', () => {
    // sanitizePath strips leading ../ then checks for remaining ..
    expect(sanitizePath('../../etc/passwd')).not.toContain('..');
    expect(sanitizePath('../secret')).not.toContain('..');
  });

  it('normalizes valid paths', () => {
    expect(sanitizePath('user1/folder1/file.txt')).toBe('user1/folder1/file.txt');
    expect(sanitizePath('./user1/file.txt')).toBe('user1/file.txt');
  });
});

describe('sanitizeFilename', () => {
  it('removes dangerous characters', () => {
    expect(sanitizeFilename('file<script>.txt')).not.toContain('<');
    expect(sanitizeFilename('../../etc/passwd')).not.toContain('..');
  });

  it('preserves normal filenames', () => {
    expect(sanitizeFilename('my-file (1).pdf')).toBe('my-file (1).pdf');
  });

  it('limits length to 255', () => {
    const long = 'a'.repeat(300) + '.txt';
    expect(sanitizeFilename(long).length).toBeLessThanOrEqual(255);
  });
});

describe('generateStorageKey', () => {
  it('generates valid key with org/workspace structure', () => {
    const key = generateStorageKey({ organizationId: 'org1', workspaceId: 'ws1', filename: 'test.pdf' });
    expect(key).toMatch(/^organizations\/org1\/workspaces\/ws1\/files\/.*\.pdf$/);
  });
});

describe('generateTempKey', () => {
  it('generates chunk path', () => {
    expect(generateTempKey('upload123', 5)).toBe('temp/chunks/upload123/5');
  });
});
