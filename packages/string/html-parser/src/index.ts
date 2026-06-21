export function isTag(str: string): boolean {
  // Normalize the string by trimming and converting to lowercase
  str = str.trim().toLowerCase();

  // Check for valid start and end characters
  if (!str.startsWith("<") || (!str.endsWith(">") && !str.endsWith("/>"))) {
    return false;
  }

  // Enhanced Regex (Case-insensitive, Handles attributes, and spaces correctly, plus Angular events)
  const tagRegex =
    /^<\/?[a-z][\w-]*(\s+[\w-\[\]]*(?:(?:\(\s*\w+\s*\))?=\s*(?:".*?"|'.*?'|[^'">\s]+))?)*\s*\/?>$/;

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
  let allElements: string[] = [];
  let currentElement = "";
  let currentScopeOpenTag = 0;
  let lastTextIndex = -1;
  for (let i = 0; i < htmlString.length; i++) {
    let caracter = htmlString[i];
    if (caracter === "<") {
      currentScopeOpenTag++;
      if (currentScopeOpenTag === 1) {
        if (currentElement !== "") {
          lastTextIndex = allElements.push(currentElement) - 1;
        }
        currentElement = "";
      }
    }
    currentElement += caracter;
    if (caracter === ">") {
      currentScopeOpenTag--;
      if (currentScopeOpenTag === 0) {
        allElements.push(currentElement);
        currentElement = "";
        lastTextIndex = -1;
      } else if (currentScopeOpenTag < 0) {
        currentScopeOpenTag = 0;
      }
    } else if (i === htmlString.length - 1) {
      // "<" sin cerrar: no era un tag, es texto suelto al final
      if (currentScopeOpenTag > 0 && lastTextIndex !== -1) {
        allElements[lastTextIndex] += currentElement;
      } else {
        allElements.push(currentElement);
      }
    }
  }

  return allElements;
}
