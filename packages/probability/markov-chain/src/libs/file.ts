import { readFile } from 'node:fs/promises';

/**
 * Reads a UTF-8 text file from disk.
 *
 * @param filePath Path to the file to read.
 * @returns The file contents as a string.
 * @throws Re-throws any filesystem error (e.g. the file does not exist).
 */
export const readTxt = async (filePath: string): Promise<string> => {
  return readFile(filePath, 'utf-8');
};
