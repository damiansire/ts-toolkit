function isEmptyObject(obj) {
    return Object.keys(obj).length === 0;
}

function isSimpleObject(object) {
    return typeof object === 'object' && object !== null && !(object instanceof Date) && !Array.isArray(object);
}


function isArrayOrObject(object) {
    if (object === null) {
        throw new Error(`An object or array was expected, but received null`);
    }
    else if (typeof object != 'object') {
        throw new Error(`An object or array was expected, but received a ${typeof object}`);
    }
    else if (object instanceof Date) {
        throw new Error(`An object or array was expected, but received a Date`);
    }
    return true;
}

module.exports = { isSimpleObject, isArrayOrObject, isEmptyObject };