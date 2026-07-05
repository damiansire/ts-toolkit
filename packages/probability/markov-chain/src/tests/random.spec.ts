import { getRandomElementArray, getRandomElementArrayByConditionalProb } from '../libs/random';

describe('getRandomElementArray', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('throws on an empty array', () => {
    expect(() => getRandomElementArray([])).toThrow(/no puede estar vacío/);
  });

  it('selects the element at the index derived from Math.random()', () => {
    // Math.random()=0.5, length 4 -> floor(0.5*4)=2 -> tercer elemento.
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    expect(getRandomElementArray(['a', 'b', 'c', 'd'])).toBe('c');
  });
});

describe('getRandomElementArrayByConditionalProb', () => {
  const weighted = [
    { probability: 0.2, word: 'a' },
    { probability: 0.3, word: 'b' },
    { probability: 0.5, word: 'c' },
  ];

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('throws on an empty array', () => {
    expect(() => getRandomElementArrayByConditionalProb([])).toThrow(/no puede estar vacío/);
  });

  it('returns the first element when the random point falls in its band', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.1); // < 0.2
    expect(getRandomElementArrayByConditionalProb(weighted).word).toBe('a');
  });

  it('returns a middle element when the cumulative probability crosses the point', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.4); // 0.2 <= 0.4 < 0.5
    expect(getRandomElementArrayByConditionalProb(weighted).word).toBe('b');
  });

  it('falls back to the last element when probabilities do not reach the point', () => {
    // Suman 0.4; con un punto de 0.9 ninguna banda lo cruza -> último elemento.
    jest.spyOn(Math, 'random').mockReturnValue(0.9);
    const partial = [
      { probability: 0.1, word: 'x' },
      { probability: 0.3, word: 'y' },
    ];
    expect(getRandomElementArrayByConditionalProb(partial).word).toBe('y');
  });
});
