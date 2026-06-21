const { expect } = require('chai');
const { getByTag, getJSONShape } = require("../../src/libs/gets")


describe("getByTag", () => {
    describe("se pasa como parametro algo que no es un objeto o una date", () => {
        it("lanza un error si se pasa un string", () => {
            expect(() => getByTag("Damian", "name")).to.throw('An object or array was expected, but received a string');
        })
        it("lanza un error si se pasa un number", () => {
            expect(() => getByTag(42, "name")).to.throw('An object or array was expected, but received a number');
        })
        it("lanza un error si se pasa una date", () => {
            expect(() => getByTag(new Date(), "name")).to.throw('An object or array was expected, but received a Date');
        })
        it("lanza un error legible si se pasa null", () => {
            expect(() => getByTag(null, "name")).to.throw('An object or array was expected, but received null');
        })
    })
    describe("se pasa como parametro un objeto simple", () => {
        it("Si el atributo no esta, se devuelve un array vacio", () => {
            const json = { name: "Damian" }
            const result = getByTag(json, "surname");
            expect(result).to.be.an('array').that.is.empty;
        })
        it("Si el atributo  aparece una sola vez, se devuelve un array con un objeto que es ese atributo y el valor", () => {
            const json = { name: "Damian" }
            const result = getByTag(json, "name");
            expect(result).to.be.an('array').that.has.lengthOf(1);
            expect(result[0]).to.deep.equal({ name: "Damian" });
        })
        it("Si el atributo aparece varias veces, se devuelve un array con un objeto que contiene el atributo y sus contenedores", () => {
            const json = {
                "name": "Damian",
                "surname": "Sire",
                "venue": {
                    "name": "Google",
                    "address": "dummy"
                },
                "family": {
                    "mother": {
                        "name": "dummy"
                    }
                }
            }
            const expectedJson = {
                "name": "Damian",
                "venue": {
                    "name": "Google",
                },
                "family": {
                    "mother": {
                        "name": "dummy"
                    }
                }
            }
            const result = getByTag(json, "name");
            expect(result).to.be.an('array').that.has.lengthOf(1);
            expect(result[0]).to.deep.equal(expectedJson);
        })
        it("Cuando el atributo anidado se encuentra en un array, se devuelve el array que contiene los atributos anidados", () => {
            const json = {
                "name": "Damian",
                "surname": "Sire",
                "venue": {
                    "name": "Google",
                    "address": "dummy"
                },
                "family": [
                    {
                        "name": "Persona1",
                        "surname": "Apellido1",
                        "venue": {
                            "name": "Lugar1",
                            "address": "Dirección1"
                        },
                        "family": []
                    },
                    {
                        "name": "Persona2",
                        "surname": "Apellido2",
                        "venue": {
                            "name": "Lugar2",
                            "address": "Dirección2"
                        },
                        "family": []
                    }
                ]
            }
            const expectedJson = {
                "name": "Damian",
                "venue": {
                    "name": "Google",
                },
                "family": [
                    {
                        "name": "Persona1",
                        "venue": {
                            "name": "Lugar1",
                        },
                    },
                    {
                        "name": "Persona2",
                        "venue": {
                            "name": "Lugar2",
                        },
                    }
                ]
            }
            const result = getByTag(json, "name");
            expect(result).to.be.an('array').that.has.lengthOf(1);
            expect(result[0]).to.deep.equal(expectedJson);
        })
    })
    describe("se pasa como parametro un array de nivel raiz", () => {
        it("busca el tag dentro de cada elemento del array raiz", () => {
            const json = [
                { "name": "Persona1", "surname": "Apellido1" },
                { "name": "Persona2", "surname": "Apellido2" }
            ]
            const result = getByTag(json, "name");
            expect(result).to.be.an('array').that.has.lengthOf(2);
            expect(result).to.deep.equal([
                { "name": "Persona1" },
                { "name": "Persona2" }
            ]);
        })
        it("omite los elementos del array raiz que no contienen el tag", () => {
            const json = [
                { "name": "Persona1" },
                { "surname": "Apellido2" }
            ]
            const result = getByTag(json, "name");
            expect(result).to.be.an('array').that.has.lengthOf(1);
            expect(result).to.deep.equal([{ "name": "Persona1" }]);
        })
        it("devuelve un array vacio si ningun elemento del array raiz tiene el tag", () => {
            const json = [{ "surname": "Apellido1" }, { "age": 30 }]
            const result = getByTag(json, "name");
            expect(result).to.be.an('array').that.is.empty;
        })
        it("encuentra tags anidados dentro de los elementos del array raiz", () => {
            const json = [
                { "venue": { "name": "Lugar1", "address": "Dir1" } }
            ]
            const result = getByTag(json, "name");
            expect(result).to.be.an('array').that.has.lengthOf(1);
            expect(result).to.deep.equal([
                { "venue": { "name": "Lugar1" } }
            ]);
        })
    })
    describe("se pasa como parametro un objeto simple (anidados)", () => {
        it("un objeto que contiene un array, que contiene un array", () => {
            const json = {
                "family": [
                    {
                        "name": "Persona1",
                        "family": [
                            {
                                "name": "Persona2",
                                "surname": "Apellido2",
                                family: [{
                                    "name": "Persona2",
                                    "surname": "Apellido2",
                                },
                                {
                                    "name": "Persona2",
                                    "surname": "Apellido2",
                                }]
                            }
                        ]
                    },
                    {
                        "name": "Persona2",
                        "surname": "Apellido2",
                        "venue": {
                            "name": "Lugar2",
                            "address": "Dirección2"
                        },
                        "family": []
                    }
                ]
            }
            const expectedJson = {
                "family": [
                    {
                        "name": "Persona1",
                        "family": [
                            {
                                "name": "Persona2",
                                family: [{
                                    "name": "Persona2",
                                },
                                {
                                    "name": "Persona2",
                                }]
                            }
                        ]
                    },
                    {
                        "name": "Persona2",
                        "venue": {
                            "name": "Lugar2",
                        },
                    }
                ]
            }
            const result = getByTag(json, "name");
            expect(result).to.be.an('array').that.has.lengthOf(1);
            expect(result[0]).to.deep.equal(expectedJson);
        })
    })
})

describe("getJSONShape", () => {
    it("si es un objeto simple, devuelve un formato correcto", () => {
        const json =
        {
            "name": "damian",
            "surname": "sire",
            age: 2,
            "family": []
        }
        const expectedJson = {
            "name": "string",
            "surname": "string",
            "age": "number",
            "family": []
        }
        const result = getJSONShape(json);
        expect(result).to.deep.equal(expectedJson);
    })

    it("si es un objeto simple, con objetos anidados, devuelve tambien el tipo de sus objetos", () => {
        const json =
        {
            "name": "damian",
            "surname": "sire",
            age: 2,
            "venue": {
                "name": "Lugar2",
                "address": "Dirección2"
            },
            "family": []
        }
        const expectedJson = {
            "name": "string",
            "surname": "string",
            age: "number",
            "venue": {
                "name": "string",
                "address": "string"
            },
            "family": []
        }
        const result = getJSONShape(json);
        expect(result).to.deep.equal(expectedJson);
    })


    it("si es un objeto que contiene arrays con elemento del mismo tipo, devuelve el tipo de los elementos del array", () => {
        const json =
        {
            "name": "damian",
            "surname": "sire",
            age: 2,
            "venue": {
                "name": "Lugar2",
                "address": "Dirección2"
            },
            "family": [{
                "name": "dummyName",
                "connection": "Father"
            },
            {
                "name": "dummyName",
                "connection": "Father"
            },
            {
                "name": "dummyName",
                "connection": "Father"
            },
            {
                "name": "dummyName",
                "connection": "Father"
            }]
        }
        const expectedJson = {
            "name": "string",
            "surname": "string",
            age: "number",
            "venue": {
                "name": "string",
                "address": "string"
            },
            "family": [{
                "name": "string",
                "connection": "string"
            }]
        }
        const result = getJSONShape(json);
        expect(result).to.deep.equal(expectedJson);
    })

    it("si es un objeto que contiene arrays con elemento de diferente tipo, devuelve el tipo de los elementos del array", () => {
        const json =
        {
            "name": "damian",
            "surname": "sire",
            age: 2,
            "venue": {
                "name": "Lugar2",
                "address": "Dirección2"
            },
            "family": [{
                "name": "dummyName",
                "connection": "Father"
            },
            {
                "surname": "dummyName",
                "connection": "Father"
            },]
        }
        const expectedJson = {
            "name": "string",
            "surname": "string",
            age: "number",
            "venue": {
                "name": "string",
                "address": "string"
            },
            "family": [{
                "name": "string",
                "connection": "string"
            },
            {
                "surname": "string",
                "connection": "string"
            }]
        }
        const result = getJSONShape(json);
        expect(result).to.deep.equal(expectedJson);
    })

    it("lanza un Error legible (no un TypeError crudo) si se pasa null", () => {
        expect(() => getJSONShape(null)).to.throw(Error);
        expect(() => getJSONShape(null)).to.not.throw('Cannot convert undefined or null to object');
    })

    it("si un objeto contiene un array de strings, devuelve [\"string\"]", () => {
        const json = { tags: ["a", "b", "c"] };
        const expectedJson = { tags: ["string"] };
        const result = getJSONShape(json);
        expect(result).to.deep.equal(expectedJson);
    })

    it("si un objeto contiene un array de numbers, devuelve [\"number\"]", () => {
        const json = { ids: [1, 2, 3] };
        const expectedJson = { ids: ["number"] };
        const result = getJSONShape(json);
        expect(result).to.deep.equal(expectedJson);
    })

    it("si un objeto contiene un array mixto de primitivos y objetos, devuelve los tipos/formas unicos", () => {
        const json = { mixed: ["a", 1, { x: 2 }] };
        const expectedJson = { mixed: ["string", "number", { x: "number" }] };
        const result = getJSONShape(json);
        expect(result).to.deep.equal(expectedJson);
    })

    it("si la raiz es un array de primitivos, devuelve los tipos unicos", () => {
        const json = ["a", "b", 1, 2];
        const expectedJson = ["string", "number"];
        const result = getJSONShape(json);
        expect(result).to.deep.equal(expectedJson);
    })

    it("Si es un array de objetos, devuelve las formas de los objetos que no se repiten", () => {

        const json = [{
            "name": "damian",
            "surname": "sire",
        },
        {
            name: "damian",
            "venue": {
                "name": "Lugar2",
                "address": "Dirección2"
            }
        },
        ]

        const expectedJson = [{
            "name": "string",
            "surname": "string",
        },
        {
            "name": "string",
            "venue": {
                "name": "string",
                "address": "string"
            }
        },
        ]

        const result = getJSONShape(json);
        expect(result).to.deep.equal(expectedJson);
    })
})


