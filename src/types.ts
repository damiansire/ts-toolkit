/** Opciones de conexión al almacén JSON. */
export interface JsonPortableDBOptions {
  /** Ruta absoluta o relativa al archivo JSON principal. */
  path: string;
  /** Si es true, mantiene hasta 5 copias rotativas `*.bak.N` antes de cada sustitución atómica. */
  backup?: boolean;
  /** Intervalo de debounce para escrituras (ms). Por defecto 200. */
  debounceMs?: number;
}

/** Payload emitido tras una persistencia exitosa. */
export interface SavedPayload {
  path: string;
}

/** Contrato mínimo que recibe `Collection` para marcar suciedad y programar guardado. */
export interface PersistenceHost {
  notifyError(error: Error): void;
  markDirty(): void;
  scheduleSave(): void;
}

/** Documento almacenable: debe incluir `id` numérico como clave primaria en memoria. */
export type WithId = { id: number };
