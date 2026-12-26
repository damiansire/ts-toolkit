const {
  isSimpleObject,
  isArrayOrObject,
  isEmptyObject,
} = require('../../src/libs/type-verification');

describe('isEmptyObject', () => {
  it('devuelve true para un objeto sin propiedades', () => {
    expect(isEmptyObject({})).toBe(true);
  });
  it('devuelve false para un objeto con propiedades', () => {
    expect(isEmptyObject({ name: 'Damian' })).toBe(false);
  });
  it('devuelve true para un array vacio', () => {
    expect(isEmptyObject([])).toBe(true);
  });
  it('devuelve false para un array con elementos', () => {
    expect(isEmptyObject([1, 2])).toBe(false);
  });
});

describe('isSimpleObject', () => {
  it('devuelve true para un objeto plano', () => {
    expect(isSimpleObject({ name: 'Damian' })).toBe(true);
  });
  it('devuelve true para un objeto vacio', () => {
    expect(isSimpleObject({})).toBe(true);
  });
  it('devuelve false para un array', () => {
    expect(isSimpleObject([1, 2, 3])).toBe(false);
  });
  it('devuelve false para una Date', () => {
    expect(isSimpleObject(new Date())).toBe(false);
  });
  it('devuelve false para null', () => {
    expect(isSimpleObject(null)).toBe(false);
  });
});

describe('isArrayOrObject', () => {
  it('devuelve true para un objeto', () => {
    expect(isArrayOrObject({ name: 'Damian' })).toBe(true);
  });
  it('devuelve true para un array', () => {
    expect(isArrayOrObject([1, 2, 3])).toBe(true);
  });
  it('lanza un error cuando recibe algo que no es un objeto', () => {
    expect(() => isArrayOrObject('texto')).toThrow(
      'An object or array was expected, but received a string',
    );
    expect(() => isArrayOrObject(42)).toThrow(
      'An object or array was expected, but received a number',
    );
  });
  it('lanza un error cuando recibe una Date', () => {
    expect(() => isArrayOrObject(new Date())).toThrow(
      'An object or array was expected, but received a Date',
    );
  });
  it('lanza un error cuando recibe null', () => {
    expect(() => isArrayOrObject(null)).toThrow(
      'An object or array was expected, but received null',
    );
  });
});
