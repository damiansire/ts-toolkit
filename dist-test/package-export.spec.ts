describe("Package Exports", () => {
    describe("CommonJS require", () => {
        const pkg = require("../dist/index");

        it("should export TransitionMatrix", () => {
            expect(pkg.TransitionMatrix).toBeDefined();
            expect(typeof pkg.TransitionMatrix).toBe("function");
        });

        it("should export MarkovTextGenerator", () => {
            expect(pkg.MarkovTextGenerator).toBeDefined();
            expect(typeof pkg.MarkovTextGenerator).toBe("function");
        });

        it("should export utility functions", () => {
            expect(pkg.getRandomElementArray).toBeDefined();
            expect(typeof pkg.getRandomElementArray).toBe("function");

            expect(pkg.getRandomElementArrayByConditionalProb).toBeDefined();
            expect(typeof pkg.getRandomElementArrayByConditionalProb).toBe("function");

            expect(pkg.cleanText).toBeDefined();
            expect(typeof pkg.cleanText).toBe("function");

            expect(pkg.readTxt).toBeDefined();
            expect(typeof pkg.readTxt).toBe("function");
        });

        it("should create working TransitionMatrix instance", () => {
            const text = "hello world hello friend";
            const matrix = new pkg.TransitionMatrix(text);

            expect(matrix.transitionMatrix).toBeDefined();
            expect(matrix.getOcurrences("hello", "world")).toBe(1);
        });

        it("should create working MarkovTextGenerator instance", () => {
            const text = "the quick brown fox jumps over the lazy dog";
            const generator = new pkg.MarkovTextGenerator(text);

            const generated = generator.generate(5);
            expect(typeof generated).toBe("string");
            expect(generated.length).toBeGreaterThan(0);
        });

        it("should have working utility functions", () => {
            const arr = [1, 2, 3, 4, 5];
            const result = pkg.getRandomElementArray(arr);
            expect(arr).toContain(result);

            const text = "hello   world  \r\n\r\n  test";
            const cleaned = pkg.cleanText(text);
            expect(cleaned).toBe("hello world test");
        });
    });

    describe("ES6 import", () => {
        it("should support ES6 imports", async () => {
            const module = await import("../dist/index");

            expect(module.TransitionMatrix).toBeDefined();
            expect(module.MarkovTextGenerator).toBeDefined();
            expect(module.getRandomElementArray).toBeDefined();
            expect(module.cleanText).toBeDefined();
            expect(module.readTxt).toBeDefined();
        });
    });

    describe("Package integrity", () => {
        it("should have __esModule flag for compatibility", () => {
            const pkg = require("../dist/index");
            expect(pkg.__esModule).toBe(true);
        });
    });
});
