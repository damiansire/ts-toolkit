// Tipo ESTRUCTURAL (no `typeof import(...)`): DateWizard tiene un campo privado
// (`timestamp`), lo que la vuelve nominal — el build de `src` y el de `dist` son
// tipos distintos e incompatibles entre sí. Un helper compartido que corre contra
// ambos debe describir la forma PÚBLICA por interfaz, que las dos versiones
// satisfacen. (Por eso el original usaba `any`; esto lo tipa sin perder el chequeo.)
interface DateWizardInstance {
  toDate(): Date;
  getString(formatString?: string): string;
  addDays(days: number): string;
  subtractDays(days: number): string;
}
interface DateWizardCtor {
  new (dateString: string): DateWizardInstance;
  addDays(dateString: string, days: number): string;
  subtractDays(dateString: string, days: number): string;
  getString(dateString: string, formatString?: string): string;
  getTodayDate(formatString?: string): string;
}

export const testDateWizard = (DateWizard: DateWizardCtor) => {
  describe('DateWizard', () => {
    let wizard: DateWizardInstance;

    beforeAll(() => {
      expect(DateWizard).toBeDefined();
    });

    describe('class methods', () => {
      beforeEach(() => {
        wizard = new DateWizard('20-05-2024');
      });

      it('should create a DateWizard instance with the correct timestamp', () => {
        expect(wizard).toBeInstanceOf(DateWizard);
        expect(wizard.toDate()).toEqual(new Date(Date.UTC(2024, 4, 20)));
        expect(wizard.getString()).toBe('20-05-2024');
      });

      describe('constructor input validation', () => {
        it('throws on malformed strings', () => {
          expect(() => new DateWizard('garbage')).toThrow();
          expect(() => new DateWizard('')).toThrow();
          expect(() => new DateWizard('2024-05-20')).toThrow();
          expect(() => new DateWizard('5-5-2024')).toThrow();
          expect(() => new DateWizard('20/05/2024')).toThrow();
        });

        it('throws on out-of-range months (no silent roll-over)', () => {
          // mm-dd-yyyy mistake: month 25 used to roll over to 2026 silently
          expect(() => new DateWizard('12-25-2024')).toThrow();
          expect(() => new DateWizard('01-13-2024')).toThrow();
          expect(() => new DateWizard('00-05-2024')).toThrow();
        });

        it('throws on out-of-range days (no silent roll-over)', () => {
          expect(() => new DateWizard('32-01-2024')).toThrow();
          expect(() => new DateWizard('00-05-2024')).toThrow();
          expect(() => new DateWizard('31-04-2024')).toThrow(); // April has 30
          expect(() => new DateWizard('29-02-2023')).toThrow(); // not a leap year
        });

        it('accepts valid dates', () => {
          expect(() => new DateWizard('29-02-2024')).not.toThrow(); // leap year
          expect(() => new DateWizard('31-12-2024')).not.toThrow();
        });
      });

      describe('operation with dates', () => {
        describe('addDays', () => {
          it('should adds days that exceed the end of the month', () => {
            wizard.addDays(12);
            expect(wizard.getString()).toBe('01-06-2024');
          });

          it('should adds days that exceed the end of the year', () => {
            wizard.addDays(365);
            expect(wizard.getString()).toBe('20-05-2025');
          });

          it('should add days correctly', () => {
            wizard.addDays(5);
            expect(wizard.getString()).toBe('25-05-2024');
          });
          it('should handle negative days', () => {
            wizard.addDays(-7);
            expect(wizard.getString()).toBe('13-05-2024');
          });
          it('the method returns the date', () => {
            const result = wizard.addDays(-7);
            expect(result).toBe('13-05-2024');
          });
          it('should handle leap years correctly', () => {
            wizard = new DateWizard('29-02-2024'); //Leap-year
            wizard.addDays(1);
            expect(wizard.getString()).toBe('01-03-2024');
          });
        });

        describe('subtractDays', () => {
          it('should subtract days correctly', () => {
            wizard.subtractDays(10);
            expect(wizard.getString()).toBe('10-05-2024');
          });

          it('should subtract days exceed the start of the month', () => {
            wizard.subtractDays(30);
            expect(wizard.getString()).toBe('20-04-2024');
          });

          it('should subtract days exceed the start of the year', () => {
            wizard.subtractDays(366);
            expect(wizard.getString()).toBe('20-05-2023');
          });
          it('the method returns the date', () => {
            const result = wizard.subtractDays(366);
            expect(result).toBe('20-05-2023');
          });
          it('should handle leap years correctly', () => {
            wizard = new DateWizard('01-03-2024'); //Leap-year
            wizard.subtractDays(1);
            expect(wizard.getString()).toBe('29-02-2024');
          });
        });
      });

      describe('date formating', () => {
        it("correctly formats dates in the 'mm-dd-yyyy' format", () => {
          expect(wizard.getString('mm-dd-yyyy')).toBe('05-20-2024');
        });

        it("correctly formats dates in the 'dd-mm-yyyy' format", () => {
          expect(wizard.getString('dd-mm-yyyy')).toBe('20-05-2024');
        });

        it("correctly formats dates in the 'yyyy-mm-dd' format", () => {
          expect(wizard.getString('yyyy-mm-dd')).toBe('2024-05-20');
        });

        it("correctly formats dates in the 'mm/dd/yyyy' format", () => {
          expect(wizard.getString('mm/dd/yyyy')).toBe('05/20/2024');
        });

        it("correctly formats dates in the 'dd/mm/yyyy' format", () => {
          expect(wizard.getString('dd/mm/yyyy')).toBe('20/05/2024');
        });

        it("correctly formats dates in the 'yyyy/mm/dd' format", () => {
          expect(wizard.getString('yyyy/mm/dd')).toBe('2024/05/20');
        });

        it('replaces every occurrence of a repeated token (P12)', () => {
          // The day appears twice; `.replace` would only swap the first one.
          expect(wizard.getString('dd-dd')).toBe('20-20');
          expect(wizard.getString('mm/mm/mm')).toBe('05/05/05');
          expect(wizard.getString('yyyy yyyy')).toBe('2024 2024');
        });
      });
    });

    describe('static methods', () => {
      describe('addDays', () => {
        it('should adds days that exceed the end of the month', () => {
          const dateResult = DateWizard.addDays('20-05-2024', 12);
          expect(dateResult).toBe('01-06-2024');
        });

        it('should adds days that exceed the end of the year', () => {
          const dateResult = DateWizard.addDays('20-05-2024', 365);
          expect(dateResult).toBe('20-05-2025');
        });

        it('should add days correctly', () => {
          const dateResult = DateWizard.addDays('20-05-2024', 5);
          expect(dateResult).toBe('25-05-2024');
        });
        it('should handle leap years correctly', () => {
          const dateResult = DateWizard.addDays('29-02-2024', 1);
          expect(dateResult).toBe('01-03-2024');
        });

        it('should handle negative days in addDays', () => {
          const dateResult = DateWizard.addDays('20-05-2024', -7);
          expect(dateResult).toBe('13-05-2024');
        });
      });
      describe('subtractDays', () => {
        it('should subtract days correctly', () => {
          const dateResult = DateWizard.subtractDays('20-05-2024', 10);
          expect(dateResult).toBe('10-05-2024');
        });

        it('should subtract days exceed the start of the month', () => {
          const dateResult = DateWizard.subtractDays('20-05-2024', 30);
          expect(dateResult).toBe('20-04-2024');
        });

        it('should subtract days exceed the start of the year', () => {
          const dateResult = DateWizard.subtractDays('20-05-2024', 366);
          expect(dateResult).toBe('20-05-2023');
        });
        it('should handle leap years correctly', () => {
          const dateResult = DateWizard.subtractDays('01-03-2024', 1);
          expect(dateResult).toBe('29-02-2024');
        });
      });
      describe('date formating', () => {
        it("correctly formats dates in the 'mm-dd-yyyy' format", () => {
          expect(DateWizard.getString('20-05-2024', 'mm-dd-yyyy')).toBe('05-20-2024');
        });

        it("correctly formats dates in the 'dd-mm-yyyy' format", () => {
          expect(DateWizard.getString('20-05-2024', 'dd-mm-yyyy')).toBe('20-05-2024');
        });

        it("correctly formats dates in the 'yyyy-mm-dd' format", () => {
          expect(DateWizard.getString('20-05-2024', 'yyyy-mm-dd')).toBe('2024-05-20');
        });

        it("correctly formats dates in the 'mm/dd/yyyy' format", () => {
          expect(DateWizard.getString('20-05-2024', 'mm/dd/yyyy')).toBe('05/20/2024');
        });

        it("correctly formats dates in the 'dd/mm/yyyy' format", () => {
          expect(DateWizard.getString('20-05-2024', 'dd/mm/yyyy')).toBe('20/05/2024');
        });

        it("correctly formats dates in the 'yyyy/mm/dd' format", () => {
          expect(DateWizard.getString('20-05-2024', 'yyyy/mm/dd')).toBe('2024/05/20');
        });
      });
      describe('DateWizard.getTodayDate()', () => {
        // Reloj fijo (mediodía local, lejos de medianoche) inyectado con fake
        // timers: el test compara contra literales — no re-implementa la fórmula
        // de formateo (antes era tautológico) — y no depende de `new Date()`
        // real (antes flakeaba en el cruce de medianoche).
        beforeEach(() => {
          jest.useFakeTimers();
          jest.setSystemTime(new Date('2024-05-20T12:00:00'));
        });
        afterEach(() => {
          jest.useRealTimers();
        });

        const testCases: Array<{ format: string | undefined; expected: string }> = [
          { format: 'dd-mm-yyyy', expected: '20-05-2024' },
          { format: 'mm-dd-yyyy', expected: '05-20-2024' },
          { format: 'mm/dd/yyyy', expected: '05/20/2024' },
          { format: 'yyyy/mm/dd', expected: '2024/05/20' },
          { format: undefined, expected: '20-05-2024' },
        ];

        testCases.forEach((testCase) => {
          it(`should return today's date in format '${testCase.format}' (or default)`, () => {
            expect(DateWizard.getTodayDate(testCase.format)).toBe(testCase.expected);
          });
        });
      });
    });
  });
};
