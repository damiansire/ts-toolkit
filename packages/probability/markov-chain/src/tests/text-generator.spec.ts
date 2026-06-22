import { MarkovTextGenerator } from '../index';

describe('MarkovTextGenerator', () => {
  describe('Constructor', () => {
    it('should create a generator from text', () => {
      const text = 'hello world hello friend';
      const generator = new MarkovTextGenerator(text);
      expect(generator).toBeDefined();
      expect(generator.getProbabilityMatrix()).toBeDefined();
    });

    it('should build probability matrix correctly', () => {
      const text = 'cat dog cat dog';
      const generator = new MarkovTextGenerator(text);
      const probMatrix = generator.getProbabilityMatrix();

      expect(probMatrix['cat']).toBeDefined();
      expect(probMatrix['cat']![0]!.word).toBe('dog');
      expect(probMatrix['cat']![0]!.probability).toBe(1);
    });
  });

  describe('Text generation', () => {
    it('should generate exactly `length` words', () => {
      const text = 'the quick brown fox jumps over the lazy dog';
      const generator = new MarkovTextGenerator(text);
      const generated = generator.generate(5);

      const words = generated.split(' ');
      expect(words.length).toBe(5);
    });

    it('should generate `length` words with default length', () => {
      const text = 'hello world hello friend world hello';
      const generator = new MarkovTextGenerator(text);
      const generated = generator.generate();

      const words = generated.split(' ');
      expect(words.length).toBe(10);
    });

    it('should generate empty string for empty input', () => {
      const generator = new MarkovTextGenerator('');
      const generated = generator.generate(5);
      expect(generated).toBe('');
    });

    it('should generate empty string for single word input (no transitions)', () => {
      const generator = new MarkovTextGenerator('hello');
      const generated = generator.generate(3);
      expect(generated).toBe('');
    });

    it('should return empty string when length is 0', () => {
      const generator = new MarkovTextGenerator('a b a b');
      expect(generator.generate(0)).toBe('');
    });

    it('should throw on negative length', () => {
      const generator = new MarkovTextGenerator('a b a b');
      expect(() => generator.generate(-1)).toThrow();
    });
  });

  describe('Probability distribution', () => {
    it('should respect transition probabilities', () => {
      // Create a text where "start" always goes to "end".
      const text = 'start end start end start end';
      const generator = new MarkovTextGenerator(text);

      for (let i = 0; i < 5; i++) {
        const generated = generator.generate(2);
        expect(generated).toMatch(/start|end/);
      }
    });

    it('should handle multiple possible transitions', () => {
      const text = 'a b a c a d a b a c';
      const generator = new MarkovTextGenerator(text);
      const probMatrix = generator.getProbabilityMatrix();

      // "a" should have transitions to b, c, and d.
      expect(probMatrix['a']!.length).toBeGreaterThan(1);

      // Sum of probabilities should be 1.
      const totalProb = probMatrix['a']!.reduce((sum, item) => sum + item.probability, 0);
      expect(totalProb).toBeCloseTo(1, 5);
    });
  });

  describe('Real-world text generation', () => {
    it('should generate coherent-looking text from a paragraph', () => {
      const text = `
        The quick brown fox jumps over the lazy dog.
        The dog was sleeping under the tree.
        The fox was very quick and clever.
      `;
      const generator = new MarkovTextGenerator(text);
      const generated = generator.generate(10);

      expect(generated.length).toBeGreaterThan(0);
      expect(typeof generated).toBe('string');
    });

    it('should work with repeated patterns', () => {
      const text = 'I love coding. Coding is fun. Fun is good. Good is love.';
      const generator = new MarkovTextGenerator(text);
      const generated = generator.generate(8);

      const words = generated.split(' ');
      expect(words.length).toBe(8);
    });
  });

  describe('Edge cases', () => {
    it('should handle text with only two words', () => {
      const text = 'hello world';
      const generator = new MarkovTextGenerator(text);
      const generated = generator.generate(1);

      expect(generated.split(' ').length).toBe(1);
    });

    it('should handle text with newlines and extra spaces', () => {
      const text = 'hello\r\n\r\nworld   hello   friend';
      const generator = new MarkovTextGenerator(text);
      const generated = generator.generate(3);

      expect(generated.length).toBeGreaterThan(0);
    });

    it('should generate different results on multiple calls (probabilistic)', () => {
      const text = 'a b a c a d a e a f a g a h';
      const generator = new MarkovTextGenerator(text);

      const results = new Set<string>();
      for (let i = 0; i < 10; i++) {
        results.add(generator.generate(5));
      }

      expect(results.size).toBeGreaterThan(1);
    });
  });

  describe('Length parameter', () => {
    const testCases = [
      { length: 0, expectedWords: 0 },
      { length: 1, expectedWords: 1 },
      { length: 5, expectedWords: 5 },
      { length: 20, expectedWords: 20 },
    ];

    test.each(testCases)(
      'should generate $expectedWords words when length is $length',
      ({ length, expectedWords }) => {
        const text = 'the quick brown fox jumps over the lazy dog and the fox runs';
        const generator = new MarkovTextGenerator(text);
        const generated = generator.generate(length);
        const words = length === 0 ? [] : generated.split(' ');

        expect(words.length).toBe(expectedWords);
      },
    );
  });
});
