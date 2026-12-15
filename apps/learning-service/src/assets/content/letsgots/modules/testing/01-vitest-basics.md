# Vitest Basics

Vitest is a Vite-native testing framework that's fast, TypeScript-first, and Jest-compatible. It's the recommended testing tool for TypeScript projects.

## Read the syntax

In `it("adds", () => { ... })`, the string names the test. The arrow creates a function that Vitest can invoke later. Empty parentheses mean the callback takes no arguments. The braces introduce its body.

Read `expect(actual).toBe(expected)` from inside out. The expression is evaluated first, then a matcher compares the result. Use a structural matcher such as toEqual for two separately created objects with equivalent fields.

## Setup

```bash
npm install --save-dev vitest @vitest/ui
```

```json
// package.json
{
  "scripts": {
    "test": "vitest",
    "test:ui": "vitest --ui",
    "test:coverage": "vitest --coverage"
  }
}
```

## Your First Tests

```typescript
// math.test.ts
import { describe, it, expect } from 'vitest';
import { add, multiply } from './math';

describe('add', () => {
  it('adds two positive numbers', () => {
    expect(add(1, 2)).toBe(3);
  });

  it('handles negative numbers', () => {
    expect(add(-1, 1)).toBe(0);
  });
});

describe('multiply', () => {
  it('multiplies correctly', () => {
    expect(multiply(3, 4)).toBe(12);
  });
});
```

## Common Matchers

```typescript
expect(value).toBe(3); // strict equality
expect(value).toEqual({ x: 1 }); // deep equality
expect(array).toContain('item'); // array contains
expect(fn).toThrow('error message'); // throws error
expect(promise).resolves.toBe('value'); // async resolution
expect(promise).rejects.toThrow(); // async rejection
```

## Summary

Vitest makes testing TypeScript code a pleasure. Its fast HMR and TypeScript-native support mean you spend less time on tooling and more time writing good tests.

## Practice · Prove the test can fail

Implement a price rule that gives free shipping from 50 units. Test 49, 50 and 51. Temporarily replace the inclusive comparison with a strict one. Write down the failure you expect before running the tests.

<details>
<summary>Walk through the result</summary>

Only the middle case changes. If the suite stays green, make sure the test actually calls your function and that the test file was discovered. Restore the comparison, rerun and keep the boundary case even when the tests on either side pass.

</details>
