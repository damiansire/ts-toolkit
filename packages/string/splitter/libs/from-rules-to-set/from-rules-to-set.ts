import type { Rule } from '../../types';

export type RuleMap = Map<string, Set<string>>;

/**
 * Builds a lookup from each rule's open delimiter to the set of its valid close
 * delimiters. Uses a `Map` (not a plain object) so a delimiter equal to an
 * inherited property name like `constructor` or `toString` can't be mistaken for
 * a rule via the prototype chain.
 */
export const fromRuleToSet = (rules: readonly Rule[]): RuleMap => {
  const ruleMap: RuleMap = new Map();

  rules.forEach((rule) => {
    ruleMap.set(rule.open, new Set(rule.closed));
  });

  return ruleMap;
};
