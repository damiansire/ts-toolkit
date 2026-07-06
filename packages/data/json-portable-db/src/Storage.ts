import { access, copyFile, mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { dirname } from 'node:path';

const BACKUP_SLOTS = 5 as const;

/** Narrows an unknown caught value to a Node `ErrnoException` (so reading `.code` is safe). */
function isErrnoException(err: unknown): err is NodeJS.ErrnoException {
  return err instanceof Error && 'code' in err;
}

/**
 * File system access: reading, serialization, and atomic writing (tmp + rename).
 * Optional backup rotation with up to {@link BACKUP_SLOTS} versions.
 */
export class Storage {
  constructor(
    private readonly filePath: string,
    private readonly backup: boolean,
    /** Sink for non-fatal, best-effort failures (e.g. backup rotation) so they are observable instead of swallowed. */
    private readonly onWarn: (message: string) => void = (m) => console.warn(m),
  ) {}

  /**
   * Best-effort cleanup on a non-critical path: a missing file (ENOENT) is the
   * expected no-op, but any other failure is surfaced via {@link onWarn} instead
   * of being swallowed — a boundary that degrades silently is a fellow-standard
   * violation.
   */
  private ignoreMissingElseWarn(operation: string, err: unknown): void {
    if (isErrnoException(err) && err.code === 'ENOENT') {
      return;
    }
    this.onWarn(
      `[json-portable-db] ${operation} falló (no fatal, continúo): ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  /** Reads and validates the root JSON; if the file does not exist, returns an empty object. */
  async load(): Promise<Record<string, unknown[]>> {
    try {
      await access(this.filePath);
    } catch (err) {
      if (isErrnoException(err) && err.code === 'ENOENT') {
        return {};
      }
      throw err;
    }

    const buf = await readFile(this.filePath, 'utf8');
    const parsed: unknown = JSON.parse(buf);

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('json-portable-db: la raíz del JSON debe ser un objeto');
    }

    const out: Record<string, unknown[]> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(value)) {
        throw new Error(`json-portable-db: la colección "${key}" debe ser un array`);
      }
      out[key] = value;
    }
    return out;
  }

  /**
   * Writes the full payload: temporary file, backup rotation of the current file,
   * and atomic `rename` to the final destination.
   */
  async save(payload: Record<string, unknown[]>): Promise<void> {
    const dir = dirname(this.filePath);
    // Unguessable, per-write tmp name + exclusive create ('wx') so we never follow
    // a pre-existing symlink planted at a predictable path (TOCTOU hardening).
    const tmpPath = `${this.filePath}.${randomUUID()}.tmp`;
    await mkdir(dir, { recursive: true });
    const body = `${JSON.stringify(payload)}\n`;

    const fh = await open(tmpPath, 'wx');
    try {
      await fh.writeFile(body, 'utf8');
      await fh.datasync();
    } finally {
      await fh.close();
    }

    try {
      if (this.backup) {
        await this.rotateBackups();
      }
      await rename(tmpPath, this.filePath);
    } catch (err) {
      // Don't leave the orphan tmp behind if the rename/backup step fails.
      await unlink(tmpPath).catch((cleanupErr: unknown) => {
        this.ignoreMissingElseWarn('limpieza del tmp huérfano', cleanupErr);
      });
      throw err;
    }
  }

  /** Shifts `.bak.4→.bak.5`, … and copies the current file to `.bak.1`. */
  private async rotateBackups(): Promise<void> {
    try {
      await access(this.filePath);
    } catch (err) {
      if (isErrnoException(err) && err.code === 'ENOENT') {
        return;
      }
      throw err;
    }

    const oldest = `${this.filePath}.bak.${BACKUP_SLOTS}`;
    await unlink(oldest).catch((err: unknown) => {
      this.ignoreMissingElseWarn(`baja del backup más viejo (${oldest})`, err);
    });

    for (let i = BACKUP_SLOTS - 1; i >= 1; i--) {
      const from = `${this.filePath}.bak.${i}`;
      const to = `${this.filePath}.bak.${i + 1}`;
      await rename(from, to).catch((err: unknown) => {
        this.ignoreMissingElseWarn(`rotación de backup ${from} → ${to}`, err);
      });
    }

    await copyFile(this.filePath, `${this.filePath}.bak.1`);
  }
}
