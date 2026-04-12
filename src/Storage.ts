import { access, copyFile, mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import { dirname } from "node:path";

const BACKUP_SLOTS = 5 as const;

/**
 * File system access: reading, serialization, and atomic writing (tmp + rename).
 * Optional backup rotation with up to {@link BACKUP_SLOTS} versions.
 */
export class Storage {
  constructor(
    private readonly filePath: string,
    private readonly backup: boolean,
  ) {}

  /** Reads and validates the root JSON; if the file does not exist, returns an empty object. */
  async load(): Promise<Record<string, unknown[]>> {
    try {
      await access(this.filePath);
    } catch (err) {
      const e = err as NodeJS.ErrnoException;
      if (e.code === "ENOENT") {
        return {};
      }
      throw err;
    }

    const buf = await readFile(this.filePath, "utf8");
    const parsed: unknown = JSON.parse(buf);

    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("json-portable-db: la raíz del JSON debe ser un objeto");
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
    const tmpPath = `${this.filePath}.tmp`;
    await mkdir(dir, { recursive: true });
    const body = `${JSON.stringify(payload)}\n`;
    
    const fh = await open(tmpPath, "w");
    try {
      await fh.writeFile(body, "utf8");
      await fh.datasync();
    } finally {
      await fh.close();
    }

    if (this.backup) {
      await this.rotateBackups();
    }

    await rename(tmpPath, this.filePath);
  }

  /** Shifts `.bak.4→.bak.5`, … and copies the current file to `.bak.1`. */
  private async rotateBackups(): Promise<void> {
    try {
      await access(this.filePath);
    } catch (err) {
      const e = err as NodeJS.ErrnoException;
      if (e.code === "ENOENT") {
        return;
      }
      throw err;
    }

    const oldest = `${this.filePath}.bak.${BACKUP_SLOTS}`;
    await unlink(oldest).catch(() => {
      /* ignore if it does not exist */
    });

    for (let i = BACKUP_SLOTS - 1; i >= 1; i--) {
      const from = `${this.filePath}.bak.${i}`;
      const to = `${this.filePath}.bak.${i + 1}`;
      await rename(from, to).catch(() => {
        /* ignore if from does not exist */
      });
    }

    await copyFile(this.filePath, `${this.filePath}.bak.1`);
  }
}
