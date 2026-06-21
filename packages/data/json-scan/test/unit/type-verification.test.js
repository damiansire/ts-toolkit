const { expect } = require('chai');
const { isSimpleObject, isArrayOrObject, isEmptyObject } = require("../../src/libs/type-verification")

describe("isEmptyObject", () => {
    it("devuelve true para un objeto sin propiedades", () => {
        expect(isEmptyObject({})).to.be.true;
    })
    it("devuelve false para un objeto con propiedades", () => {
        expect(isEmptyObject({ name: "Damian" })).to.be.false;
    })
    it("devuelve true para un array vacio", () => {
        expect(isEmptyObject([])).to.be.true;
    })
    it("devuelve false para un array con elementos", () => {
        expect(isEmptyObject([1, 2])).to.be.false;
    })
})

describe("isSimpleObject", () => {
    it("devuelve true para un objeto plano", () => {
        expect(isSimpleObject({ name: "Damian" })).to.be.true;
    })
    it("devuelve true para un objeto vacio", () => {
        expect(isSimpleObject({})).to.be.true;
    })
    it("devuelve false para un array", () => {
        expect(isSimpleObject([1, 2, 3])).to.be.false;
    })
    it("devuelve false para una Date", () => {
        expect(isSimpleObject(new Date())).to.be.false;
    })
    it("devuelve false para null", () => {
        expect(isSimpleObject(null)).to.be.false;
    })
})

describe("isArrayOrObject", () => {
    it("devuelve true para un objeto", () => {
        expect(isArrayOrObject({ name: "Damian" })).to.be.true;
    })
    it("devuelve true para un array", () => {
        expect(isArrayOrObject([1, 2, 3])).to.be.true;
    })
    it("lanza un error cuando recibe algo que no es un objeto", () => {
        expect(() => isArrayOrObject("texto")).to.throw('An object or array was expected, but received a string');
        expect(() => isArrayOrObject(42)).to.throw('An object or array was expected, but received a number');
    })
    it("lanza un error cuando recibe una Date", () => {
        expect(() => isArrayOrObject(new Date())).to.throw('An object or array was expected, but received a Date');
    })
    it("lanza un error cuando recibe null", () => {
        expect(() => isArrayOrObject(null)).to.throw('An object or array was expected, but received null');
    })
})
