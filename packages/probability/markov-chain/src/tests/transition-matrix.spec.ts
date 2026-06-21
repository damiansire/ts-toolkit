const { TransitionMatrix } = require("../libs/transition-matrix");

describe("TransitionMatrix", () => {
  describe("Constructor and initialization", () => {
    it("should create an empty matrix when given empty text", () => {
      const transitionMatrix = new TransitionMatrix("");
      expect(Object.keys(transitionMatrix.transitionMatrix).length).toBe(0);
    });

    it("should create a matrix from simple text", () => {
      const text = "hello world hello";
      const transitionMatrix = new TransitionMatrix(text);
      expect(transitionMatrix.getOcurrences("hello", "world")).toBe(1);
    });
  });

  describe("addElement", () => {
    it("should add a single transition", () => {
      const transitionMatrix = new TransitionMatrix("");
      transitionMatrix.addElement("hello", "world");

      expect(transitionMatrix.getOcurrences("hello", "world")).toBe(1);
      expect(transitionMatrix.getAmountInState("hello")).toBe(1);
    });

    it("should increment count for repeated transitions", () => {
      const transitionMatrix = new TransitionMatrix("");
      transitionMatrix.addElement("hello", "world");
      transitionMatrix.addElement("hello", "world");
      transitionMatrix.addElement("hello", "world");

      expect(transitionMatrix.getOcurrences("hello", "world")).toBe(3);
      expect(transitionMatrix.getAmountInState("hello")).toBe(3);
    });

    it("should handle multiple different transitions from same state", () => {
      const transitionMatrix = new TransitionMatrix("");
      transitionMatrix.addElement("hello", "world");
      transitionMatrix.addElement("hello", "there");
      transitionMatrix.addElement("hello", "friend");

      expect(transitionMatrix.getOcurrences("hello", "world")).toBe(1);
      expect(transitionMatrix.getOcurrences("hello", "there")).toBe(1);
      expect(transitionMatrix.getOcurrences("hello", "friend")).toBe(1);
      expect(transitionMatrix.getAmountInState("hello")).toBe(3);
    });
  });

  describe("Parameterized tests with different texts", () => {
    const testCases = [
      {
        description: "simple repeated pattern",
        text: "cat dog cat dog cat",
        from: "cat",
        to: "dog",
        expectedOccurrences: 2,
        expectedAmount: 2
      },
      {
        description: "mixed transitions",
        text: "the quick brown fox jumps over the lazy dog",
        from: "the",
        to: "quick",
        expectedOccurrences: 1,
        expectedAmount: 2
      },
      {
        description: "single word repeated",
        text: "hello hello hello hello",
        from: "hello",
        to: "hello",
        expectedOccurrences: 3,
        expectedAmount: 3
      }
    ];

    test.each(testCases)(
      "should correctly build matrix for $description",
      ({ text, from, to, expectedOccurrences, expectedAmount }) => {
        const transitionMatrix = new TransitionMatrix(text);
        expect(transitionMatrix.getOcurrences(from, to)).toBe(expectedOccurrences);
        expect(transitionMatrix.getAmountInState(from)).toBe(expectedAmount);
      }
    );
  });

  describe("Edge cases", () => {
    it("should handle single word text", () => {
      const transitionMatrix = new TransitionMatrix("hello");
      expect(Object.keys(transitionMatrix.transitionMatrix).length).toBe(0);
    });

    it("should handle text with extra whitespace", () => {
      const text = "hello    world   hello    world";
      const transitionMatrix = new TransitionMatrix(text);
      expect(transitionMatrix.getOcurrences("hello", "world")).toBe(2);
    });

    it("should handle text with newlines", () => {
      const text = "hello\r\n\r\nworld\r\n\r\nhello";
      const transitionMatrix = new TransitionMatrix(text);
      expect(transitionMatrix.getOcurrences("hello", "world")).toBe(1);
    });
  });

  describe("Real-world text samples", () => {
    it("should build matrix from a sentence", () => {
      const text = "The quick brown fox jumps over the lazy dog";
      const transitionMatrix = new TransitionMatrix(text);

      expect(transitionMatrix.getOcurrences("quick", "brown")).toBe(1);
      expect(transitionMatrix.getOcurrences("brown", "fox")).toBe(1);
      // Text is cleaned and 'The' appears only once at the start
      expect(transitionMatrix.getAmountInState("the")).toBe(1);
    });

    it("should build matrix from a paragraph", () => {
      const text = "I love programming. Programming is fun. Fun is what I love.";
      const transitionMatrix = new TransitionMatrix(text);

      // Check that the matrix has some content
      expect(Object.keys(transitionMatrix.transitionMatrix).length).toBeGreaterThan(0);
      expect(transitionMatrix.getAmountInState("is")).toBeGreaterThan(0);
    });
  });

  describe("Probability calculations", () => {
    it("should track state amounts correctly for probability", () => {
      const text = "a b a c a b a d";
      const transitionMatrix = new TransitionMatrix(text);

      const totalFromA = transitionMatrix.getAmountInState("a");
      const bTransitions = transitionMatrix.getOcurrences("a", "b");
      const cTransitions = transitionMatrix.getOcurrences("a", "c");
      const dTransitions = transitionMatrix.getOcurrences("a", "d");

      expect(totalFromA).toBe(bTransitions + cTransitions + dTransitions);
    });
  });
});
