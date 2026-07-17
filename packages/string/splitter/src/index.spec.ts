import { describe, test, expect } from '@jest/globals';
import { typeScriptCases } from './tests/typescript.testdata';
import { customSplit } from '.';

const options = {
  breakCharacters: ['{', '}', ';', ':', ',', '=', '+', '(', ')', '.', ' ', '[', ']'],
  ignoreCharacters: ['\n', '\t', ' '],
  customRules: [
    { open: '"', closed: ['"'] },
    { open: "'", closed: ["'"] },
  ],
};

describe('customSplit', () => {
  describe('should split Typescript code string into tokens', () => {
    typeScriptCases.forEach(({ input, expectedOutput }) => {
      test(`should split '${input}' into tokens correctly`, () => {
        const result = customSplit(input, options);
        expect(result).toEqual(expectedOutput);
      });
    });
  });

  describe('input that does NOT end in a break character', () => {
    test('a single identifier is returned once (no duplicated suffix tokens)', () => {
      expect(customSplit('abc', options)).toEqual(['abc']);
    });

    test('two words separated by a break char, last word without trailing break', () => {
      expect(customSplit('ab cd', options)).toEqual(['ab', 'cd']);
    });

    test('a statement without a trailing semicolon', () => {
      expect(customSplit('const x = 5', options)).toEqual(['const', 'x', '=', '5']);
    });

    test('the same statement with a trailing break char yields the same tokens plus the break', () => {
      expect(customSplit('const x = 5;', options)).toEqual(['const', 'x', '=', '5', ';']);
    });
  });

  describe('edge cases', () => {
    test('empty string returns an empty array', () => {
      expect(customSplit('', options)).toEqual([]);
    });

    test('only ignore characters returns an empty array', () => {
      expect(customSplit('   \n\t', options)).toEqual([]);
    });
  });
});
