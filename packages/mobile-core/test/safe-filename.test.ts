import { describe, expect, it } from 'vitest';
import { displayFilename, safeFilename } from '../src/files/safe-filename';

const PDF = 'application/pdf';

describe('safeFilename', () => {
  it('keeps a hostile filename inside the cache', () => {
    expect(safeFilename('../../evil.sh', PDF)).toBe('evil.sh');
    expect(safeFilename('a/b\\c.pdf', PDF)).toBe('abc.pdf');
    expect(safeFilename('\u202Efdp.exe', PDF)).toBe('fdp.exe');
    expect(safeFilename('/etc/passwd', PDF)).toBe('etcpasswd');
    expect(safeFilename('..\\..\\Library\\x.db', PDF)).toBe('Libraryx.db');
    expect(safeFilename('in\u0000vo\u0007ice\n.pdf', PDF)).toBe('invoice.pdf');
    expect(safeFilename('C:report.pdf', PDF)).toBe('Creport.pdf');
    expect(safeFilename('zmluva..pdf', PDF)).toBe('zmluva.pdf');
  });

  it('drops lone surrogates', () => {
    expect(safeFilename('a\uD800b\uDFFF.pdf', PDF)).toBe('ab.pdf');
    expect(displayFilename('x\uDC00.pdf')).toBe('x.pdf');
  });

  it('falls back to priloha.pdf for application/pdf without a name', () => {
    expect(safeFilename(null, PDF)).toBe('priloha.pdf');
    expect(safeFilename('', PDF)).toBe('priloha.pdf');
    expect(safeFilename('   ', 'application/PDF; name="x"')).toBe('priloha.pdf');
    expect(safeFilename('..', 'image/jpeg')).toBe('priloha.jpg');
    expect(safeFilename('/\u202E\u0001', 'text/plain')).toBe('priloha.txt');
  });

  it('falls back to priloha without an extension for an unknown content type', () => {
    expect(safeFilename(null, 'application/x-unknown')).toBe('priloha');
    expect(safeFilename(null, 'application/../../evil')).toBe('priloha');
  });

  it('trims long names keeping the extension', () => {
    const trimmed = safeFilename(`${'a'.repeat(300)}.pdf`, PDF);

    expect(trimmed).toHaveLength(120);
    expect(trimmed.endsWith('.pdf')).toBe(true);
    expect(safeFilename('b'.repeat(200), PDF)).toBe('b'.repeat(120));
  });

  it('keeps the name within the file system byte limit without splitting characters', () => {
    const trimmed = safeFilename(`${'😀'.repeat(130)}.pdf`, PDF);

    expect(new TextEncoder().encode(trimmed).byteLength).toBeLessThanOrEqual(240);
    expect(trimmed).toBe(`${'😀'.repeat(59)}.pdf`);
    expect(safeFilename(`${'ž'.repeat(130)}.pdf`, PDF)).toBe(`${'ž'.repeat(116)}.pdf`);
  });

  it('keeps an ordinary Slovak name as it is', () => {
    expect(safeFilename('Faktúra 2026-11 (kópia).pdf', PDF)).toBe('Faktúra 2026-11 (kópia).pdf');
  });
});

describe('displayFilename', () => {
  it('shows the name without control and direction override characters', () => {
    expect(displayFilename('\u202Efdp.exe')).toBe('fdp.exe');
    expect(displayFilename('a\u0000b.pdf')).toBe('ab.pdf');
  });

  it('names an attachment without a usable name', () => {
    expect(displayFilename(null)).toBe('Príloha bez názvu');
    expect(displayFilename('\u202E ')).toBe('Príloha bez názvu');
  });
});
