/** Hard upper bound on input length before evaluating the tag regex (defense in depth). */
const MAX_TAG_LENGTH = 10_000;

/**
 * Returns whether `str` is a single, well-formed HTML tag (opening, closing or
 * self-closing, optionally with attributes including Angular-style bindings).
 *
 * The matcher is linear (no nested ambiguous quantifiers) and bounded by
 * {@link MAX_TAG_LENGTH}, so it is safe to run over untrusted input without
 * risking catastrophic regex backtracking (ReDoS).
 *
 * @param str The string to test.
 * @returns true if `str` is a valid single HTML tag, false otherwise.
 * @example
 * isTag("<div>"); // Returns: true
 * isTag('<img src="a.png" />'); // Returns: true
 * isTag("not a tag"); // Returns: false
 */
export function isTag(str: string): boolean {
  if (str.length > MAX_TAG_LENGTH) {
    return false;
  }
  str = str.trim().toLowerCase();
  if (!str.startsWith('<') || !str.endsWith('>')) {
    return false;
  }
  // Linear matcher: each attribute group starts with `\s+` and then REQUIRES at
  // least one attribute-name char, so a run of spaces can't be partitioned
  // ambiguously across `*` iterations (the source of the old ReDoS).
  const attrName = '[(\\[]{0,2}[\\w:.\\-$]+[)\\]]{0,2}';
  const attrValue = '=\\s*(?:"[^"]*"|\'[^\']*\'|\\{[^}]*\\}|[^\'">\\s]+)';
  const tagRegex = new RegExp(`^</?[a-z][\\w-]*(?:\\s+${attrName}(?:${attrValue})?)*\\s*/?>$`);
  return tagRegex.test(str);
}

/**
 * Splits an HTML string into top-level elements and text nodes.
 *
 * Nesting is tracked by counting `<` and `>` characters without any quote- or
 * comment-state awareness. As a result, markup where `<` or `>` appears outside
 * of a tag-delimiting position will desynchronize the counter, e.g.:
 * attribute values containing the characters (`<a title="3 < 5">`), comments
 * (`<!-- a > b -->`) or CDATA sections (`<![CDATA[ ... ]]>`). For such input the
 * split is not guaranteed to be correct. It targets well-formed, simple markup;
 * for robust parsing use a real tokenizer.
 *
 * @param htmlString The HTML string to split.
 * @returns An array of element and text-node strings, in document order.
 */
export function splitHtmlIntoElements(htmlString: string) {
  const allElements: string[] = [];
  let currentElement = '';
  let currentScopeOpenTag = 0;
  let lastTextIndex = -1;
  for (let i = 0; i < htmlString.length; i++) {
    const caracter = htmlString[i];
    if (caracter === '<') {
      currentScopeOpenTag++;
      if (currentScopeOpenTag === 1) {
        if (currentElement !== '') {
          lastTextIndex = allElements.push(currentElement) - 1;
        }
        currentElement = '';
      }
    }
    currentElement += caracter;
    if (caracter === '>') {
      currentScopeOpenTag--;
      if (currentScopeOpenTag === 0) {
        allElements.push(currentElement);
        currentElement = '';
        lastTextIndex = -1;
      } else if (currentScopeOpenTag < 0) {
        currentScopeOpenTag = 0;
      }
    }
  }

  // Flush del remanente: un scope que nunca volvió a 0 (p.ej. "<" sin cerrar, o
  // markup desbalanceado que termina en ">") deja texto acumulado en
  // currentElement. Hay que volcarlo SIEMPRE, no solo cuando el último carácter
  // no es ">", si no se pierde contenido en silencio. Si hay un "<" abierto y un
  // nodo de texto previo, es texto suelto que se re-anexa; si no, es un nodo propio.
  if (currentElement !== '') {
    if (currentScopeOpenTag > 0 && lastTextIndex !== -1) {
      allElements[lastTextIndex] += currentElement;
    } else {
      allElements.push(currentElement);
    }
  }

  return allElements;
}
