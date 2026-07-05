const { isSimpleObject, isArrayOrObject, isEmptyObject } = require('./type-verification');

const { removeDuplicates } = require('./remove-duplicates');

function _getTagRecursiveInArray(value, tag) {
  const deepSearchArr = [];
  value.forEach((element) => {
    if (isSimpleObject(element)) {
      const deepSearch = _getTagRecursive(element, tag);
      if (deepSearch) {
        deepSearchArr.push(deepSearch);
      }
    } else if (Array.isArray(element)) {
      // Arreglo anidado dentro de un arreglo: aplanar la búsqueda.
      deepSearchArr.push(..._getTagRecursiveInArray(element, tag));
    }
    // Primitivos (string/number/etc.) se ignoran: antes se recursaba sobre
    // ellos y Object.entries('hello') producía índice→carácter, así que un tag
    // numérico contra un array de strings devolvía datos incorrectos.
  });
  return deepSearchArr;
}

/**
 * Recursively searches for objects with a specified tag within a JSON structure.
 *
 * @param {Object} searchableObject - The JSON object to search within.
 * @param {string} tag - The tag to search for.
 * @returns {Object | null} - An object containing the tag and its containers, or null if not found.
 */
function _getTagRecursive(searchableObject, tag) {
  const entries = Object.entries(searchableObject);

  const newObj = {};
  entries.forEach(([key, value]) => {
    if (key === tag) {
      newObj[key] = searchableObject[key];
    } else if (isSimpleObject(value)) {
      const deepSearch = _getTagRecursive(value, tag);
      if (deepSearch) {
        newObj[key] = deepSearch;
      }
    } else if (Array.isArray(value)) {
      const deepSearchArr = _getTagRecursiveInArray(value, tag);
      if (deepSearchArr.length) {
        newObj[key] = deepSearchArr;
      }
    }
  });

  return isEmptyObject(newObj) ? null : newObj;
}

/**
 * Retrieves objects containing a specified tag within a JSON structure.
 *
 * @param {Object | Array} json - The JSON object or array to search within.
 * @param {string} tag - The tag to search for.
 * @returns {Array} - An array of objects containing the specified tag.
 */
function getByTag(json, tag) {
  isArrayOrObject(json);
  // Array.isArray must be checked first: typeof [] === 'object', so an object-first
  // branch would swallow root arrays and the array branch would be dead code.
  if (Array.isArray(json)) {
    return _getTagRecursiveInArray(json, tag);
  } else {
    const result = _getTagRecursive(json, tag);
    if (result) {
      return [result];
    }
  }
  return [];
}

function getType(element) {
  if (typeof element != 'object') {
    return typeof element;
  } else if (Array.isArray(element)) {
    return 'array';
  } else if (element instanceof Date) {
    return 'date';
  } else if (element === null) {
    return 'null';
  }
  return 'object';
}

// Shape of a single array element: nested objects recurse into getShape, while
// primitives (and other non-objects) report their getType, e.g. "string" / "number".
// Using getShape on a primitive would do Object.entries(primitive) and yield garbage
// ({} for numbers, { "0": "string" } for strings).
function getElementShape(value) {
  return isSimpleObject(value) ? getShape(value) : getType(value);
}

function getShape(obj) {
  const shape = {};
  const entries = Object.entries(obj);
  entries.forEach(([key, value]) => {
    const type = getType(value);
    if (type === 'object') {
      shape[key] = getShape(value);
    } else if (type === 'array') {
      const arrayTypes = value.map(getElementShape);
      const uniqueTypes = removeDuplicates(arrayTypes);
      shape[key] = uniqueTypes;
    } else {
      shape[key] = type;
    }
  });
  return shape;
}

function getJSONShape(json) {
  if (isSimpleObject(json)) {
    return getShape(json);
  } else if (Array.isArray(json)) {
    const arrayTypes = json.map(getElementShape);
    const uniqueTypes = removeDuplicates(arrayTypes);
    return uniqueTypes;
  }
  throw new Error('format not considered');
}

module.exports = { getByTag, getJSONShape };
