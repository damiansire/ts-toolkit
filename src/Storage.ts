import { access, copyFile, mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const BACKUP_SLOTS = 5 as const;

/**
 * Acceso al sistema de archivos: lectura, serialización y escritura atómica (tmp + rename).
 * Rotación de respaldos opcional con hasta {@link BACKUP_SLOTS} versiones.
 */
export class Storage {
  constructor(
    private readonly filePath: string,
    private readonly backup: boolean,
  ) {}

  /** Lee y valida el JSON raíz; si no existe el archivo, devuelve objeto vacío. */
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
   * Escribe el payload completo: archivo temporal, rotación de backups del archivo actual,
   * y `rename` atómico sobre el destino final.
   */
  async save(payload: Record<string, unknown[]>): Promise<void> {
    const dir = dirname(this.filePath);
    const tmpPath = `${this.filePath}.tmp`;
    await mkdir(dir, { recursive: true });
    const body = `${JSON.stringify(payload)}\n`;
    await writeFile(tmpPath, body, "utf8");

    if (this.backup) {
      await this.rotateBackups();
    }

    await rename(tmpPath, this.filePath);
  }

  /** Desplaza `.bak.4→.bak.5`, … y copia el archivo actual a `.bak.1`. */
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
      /* ignorar si no existe */
    });

    for (let i = BACKUP_SLOTS - 1; i >= 1; i--) {
      const from = `${this.filePath}.bak.${i}`;
      const to = `${this.filePath}.bak.${i + 1}`;
      await rename(from, to).catch(() => {
        /* ignorar si from no existe */
      });
    }

    await copyFile(this.filePath, `${this.filePath}.bak.1`);
  }
}
