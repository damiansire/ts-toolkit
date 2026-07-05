import { CounterweightStack } from './counterweight-stack';

describe('CounterweightStack', () => {
  it('pushes elements and reports its size', () => {
    const stack = new CounterweightStack<string>([]);
    stack.push('a');
    stack.push('b');
    expect(stack.size()).toBe(2);
    expect(stack.isEmpty()).toBe(false);
  });

  it('only pops when a valid counterweight is provided', () => {
    const stack = new CounterweightStack<string>([
      { mainElement: 'key', counterweights: ['lock'] },
    ]);
    stack.push('key');

    expect(stack.pop('wrong')).toBeUndefined();
    expect(stack.size()).toBe(1);

    expect(stack.pop('lock')).toBe('key');
    expect(stack.isEmpty()).toBe(true);
  });

  it('returns undefined when popping an empty stack', () => {
    const stack = new CounterweightStack<number>([]);
    expect(stack.pop(0)).toBeUndefined();
  });

  it('peeks the top element without removing it', () => {
    const stack = new CounterweightStack<number>([]);
    stack.push(10);
    expect(stack.peek()).toBe(10);
    expect(stack.size()).toBe(1);
  });
});
