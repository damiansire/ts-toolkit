/**
 * Immutable-ish calendar date helper around a UTC timestamp, parsed from and
 * formatted to a `dd-mm-yyyy` string. Validates on construction (rejects
 * impossible calendar dates like `31-02-2024`).
 *
 * @example
 * ```ts
 * const d = new DateWizard('28-02-2024');
 * d.addDays(1);            // '29-02-2024' (2024 is a leap year)
 * d.getString('yyyy/mm/dd'); // '2024/02/29'
 * DateWizard.addDays('31-12-2023', 1); // '01-01-2024'
 * ```
 */
class DateWizard {
  private timestamp: number;

  /**
   * @param dateString - A calendar date in `dd-mm-yyyy` format.
   * @throws {Error} If `dateString` is not `dd-mm-yyyy` or names a date that does not exist.
   */
  constructor(dateString: string) {
    if (typeof dateString !== 'string' || !/^\d{2}-\d{2}-\d{4}$/.test(dateString)) {
      throw new Error(`Invalid date string: "${dateString}". Expected format "dd-mm-yyyy".`);
    }

    // El regex ya garantizó exactamente tres grupos numéricos, así que Number()
    // sobre cada parte nunca es NaN — no hace falta el `!` (non-null assertion),
    // que el estándar prohíbe en producción.
    const parts = dateString.split('-');
    const day = Number(parts[0]);
    const month = Number(parts[1]);
    const year = Number(parts[2]);
    const timestamp = Date.UTC(year, month - 1, day);
    const date = new Date(timestamp);

    // Round-trip check: Date.UTC silently rolls over out-of-range values
    // (e.g. month 25 -> next year). If any field changed, the date is invalid.
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      throw new Error(`Invalid date: "${dateString}". The date does not exist in the calendar.`);
    }

    this.timestamp = timestamp;
  }

  /**
   * Shifts this date by `days` (mutates in place) and returns the new `dd-mm-yyyy` string.
   * @param days - Number of days to add; negative subtracts.
   * @returns The resulting date formatted as `dd-mm-yyyy`.
   * @example new DateWizard('01-01-2024').addDays(31); // '01-02-2024'
   */
  addDays(days: number): string {
    this.timestamp += days * 24 * 60 * 60 * 1000;
    return this.getString();
  }

  /**
   * Shifts this date back by `days` (mutates in place).
   * @param days - Number of days to subtract.
   * @returns The resulting date formatted as `dd-mm-yyyy`.
   * @example new DateWizard('01-02-2024').subtractDays(31); // '01-01-2024'
   */
  subtractDays(days: number): string {
    return this.addDays(-days);
  }

  /**
   * @returns A native `Date` at the current UTC timestamp (a fresh copy each call).
   * @example new DateWizard('15-06-2024').toDate().getUTCMonth(); // 5
   */
  toDate(): Date {
    return new Date(this.timestamp);
  }

  /**
   * Formats the current date, replacing the `dd`, `mm` and `yyyy` tokens.
   * @param formatString - Template with `dd`/`mm`/`yyyy` tokens. Defaults to `dd-mm-yyyy`.
   * @returns The formatted date string.
   * @example new DateWizard('05-06-2024').getString('yyyy/mm/dd'); // '2024/06/05'
   */
  getString(formatString = 'dd-mm-yyyy'): string {
    const date = this.toDate();
    const day = date.getUTCDate().toString().padStart(2, '0');
    const month = (date.getUTCMonth() + 1).toString().padStart(2, '0');
    const year = date.getUTCFullYear().toString();

    return formatString.replaceAll('dd', day).replaceAll('mm', month).replaceAll('yyyy', year);
  }

  //Static Methods

  /**
   * One-shot: parses `dateString`, adds `days`, returns the `dd-mm-yyyy` result.
   * @param dateString - Start date in `dd-mm-yyyy` format.
   * @param days - Number of days to add; negative subtracts.
   * @returns The resulting date formatted as `dd-mm-yyyy`.
   * @throws {Error} If `dateString` is invalid (see the constructor).
   * @example DateWizard.addDays('31-12-2023', 1); // '01-01-2024'
   */
  static addDays(dateString: string, days: number): string {
    const dateWizard = new DateWizard(dateString);
    dateWizard.addDays(days);
    return dateWizard.getString();
  }

  /**
   * One-shot: parses `dateString`, subtracts `days`, returns the `dd-mm-yyyy` result.
   * @param dateString - Start date in `dd-mm-yyyy` format.
   * @param days - Number of days to subtract.
   * @returns The resulting date formatted as `dd-mm-yyyy`.
   * @throws {Error} If `dateString` is invalid (see the constructor).
   * @example DateWizard.subtractDays('01-01-2024', 1); // '31-12-2023'
   */
  static subtractDays(dateString: string, days: number): string {
    const dateWizard = new DateWizard(dateString);
    dateWizard.subtractDays(days);
    return dateWizard.getString();
  }

  /**
   * One-shot: parses `dateString` and re-formats it with `formatString`.
   * @param dateString - Date in `dd-mm-yyyy` format.
   * @param formatString - Template with `dd`/`mm`/`yyyy` tokens. Defaults to `dd-mm-yyyy`.
   * @returns The formatted date string.
   * @throws {Error} If `dateString` is invalid (see the constructor).
   * @example DateWizard.getString('05-06-2024', 'yyyy/mm/dd'); // '2024/06/05'
   */
  static getString(dateString: string, formatString = 'dd-mm-yyyy'): string {
    const dateWizard = new DateWizard(dateString);
    return dateWizard.getString(formatString);
  }

  /**
   * Formats today's local date with the given token template.
   * @param formatString - Template with `dd`/`mm`/`yyyy` tokens. Defaults to `dd-mm-yyyy`.
   * @returns Today formatted as `formatString`.
   * @example DateWizard.getTodayDate('yyyy/mm/dd'); // e.g. '2024/06/05'
   */
  static getTodayDate = (formatString = 'dd-mm-yyyy') => {
    const hoy = new Date();
    const dia = String(hoy.getDate()).padStart(2, '0');
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const anio = hoy.getFullYear();
    const formatedDate = `${dia}-${mes}-${anio}`;
    const dateWizard = new DateWizard(formatedDate);
    return dateWizard.getString(formatString);
  };
}

// CommonJS package: the sole runtime export is the class itself.
// `export =` keeps the emitted `.d.ts` in lockstep with `module.exports = Class`,
// so consumers under node16/bundler resolution don't need a spurious `.default`
// access (and bundlers don't trip over a hand-written `__esModule` flag).
export = DateWizard;
