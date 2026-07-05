class DateWizard {
  private timestamp: number;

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

  addDays(days: number): string {
    this.timestamp += days * 24 * 60 * 60 * 1000;
    return this.getString();
  }

  subtractDays(days: number): string {
    return this.addDays(-days);
  }

  toDate(): Date {
    return new Date(this.timestamp);
  }

  getString(formatString = 'dd-mm-yyyy'): string {
    const date = this.toDate();
    const day = date.getUTCDate().toString().padStart(2, '0');
    const month = (date.getUTCMonth() + 1).toString().padStart(2, '0');
    const year = date.getUTCFullYear().toString();

    return formatString.replaceAll('dd', day).replaceAll('mm', month).replaceAll('yyyy', year);
  }

  //Static Methods
  static addDays(dateString: string, days: number): string {
    const dateWizard = new DateWizard(dateString);
    dateWizard.addDays(days);
    return dateWizard.getString();
  }

  static subtractDays(dateString: string, days: number): string {
    const dateWizard = new DateWizard(dateString);
    dateWizard.subtractDays(days);
    return dateWizard.getString();
  }

  static getString(dateString: string, formatString = 'dd-mm-yyyy'): string {
    const dateWizard = new DateWizard(dateString);
    return dateWizard.getString(formatString);
  }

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
