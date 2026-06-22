import replaceAllCustom from './index';

describe('replaceAllCustom', () => {
  test('replaces all occurrences', () => {
    const originalText = 'Hello, world! Hello, everyone!';
    const replacements = {
      from: 'Hello',
      to: 'Bye',
    };

    const newText = replaceAllCustom(originalText, replacements);

    expect(newText).toBe('Bye, world! Bye, everyone!');
  });

  // Regression guard for replace-all-regex-injection: `from` must be matched as a
  // literal string, never compiled as a regular expression. A regex `.` matches any
  // character, so a regex-based implementation would over-match; a `from` like "(" or
  // "*" would even throw a SyntaxError ("Invalid regular expression").
  describe('treats `from` as a literal string (no regex injection)', () => {
    test("'.' matches a literal dot, not 'any character'", () => {
      const result = replaceAllCustom('a.b.c axb', { from: '.', to: '-' });
      // Only the literal dots are replaced; 'a', 'x', 'b', 'c' and spaces stay.
      expect(result).toBe('a-b-c axb');
    });

    test("'(' is replaced literally and does not throw", () => {
      const result = replaceAllCustom('f(x) + g(y)', { from: '(', to: '[' });
      expect(result).toBe('f[x) + g[y)');
    });

    test("'*' is replaced literally and does not throw", () => {
      const result = replaceAllCustom('2 * 3 * 4', { from: '*', to: 'x' });
      expect(result).toBe('2 x 3 x 4');
    });

    test('a multi-char metacharacter sequence is matched verbatim', () => {
      const result = replaceAllCustom('price: $.* now', { from: '$.*', to: '0' });
      expect(result).toBe('price: 0 now');
    });
  });
});
