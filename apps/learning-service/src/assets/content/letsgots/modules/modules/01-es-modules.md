# ES Modules in TypeScript

This lesson uses ES module syntax. TypeScript also supports projects that use CommonJS. The module settings and the runtime determine how imports are emitted and loaded.

## Read the syntax

The braces in `import { add as sum }` select a named export and give it a local spelling. They do not create an object. A default import uses a local name without braces. The path tells the tools which module to load.

A type-only import can disappear from emitted code. Import a runtime value when you actually need a function call. Check the resulting file to see which dependency must be present when the program starts.

## Named Exports and Imports

```typescript
// math.ts
export function add(a: number, b: number): number {
  return a + b;
}
export function subtract(a: number, b: number): number {
  return a - b;
}
export const PI = 3.14159;

// main.ts
import { add, subtract, PI } from './math';
import { add as sum } from './math'; // rename on import
```

## Default Exports

```typescript
// config.ts
export default {
  apiUrl: 'https://api.example.com',
  timeout: 5000,
};

// app.ts
import config from './config';
console.log(config.apiUrl);
```

## Re-exports (Barrel Pattern)

```typescript
// src/index.ts — expose public API
export { add, subtract } from './math';
export { default as config } from './config';
export type { User, Order } from './types';
```

## Type-Only Imports/Exports

```typescript
// Only imports the type — zero runtime cost
import type { User } from './types';

// Mixed
import { createUser, type User } from './users';

// Re-export type only
export type { RequestHandler } from 'express';
```

## Dynamic Imports

```typescript
// Lazy load a module
async function loadDashboard() {
  const { Dashboard } = await import('./Dashboard');
  return new Dashboard();
}

// With type assertion
const module = (await import('./data')) as typeof import('./data');
```

## Summary

ES modules in TypeScript are straightforward — the key addition is `import type` for type-only imports that disappear at runtime.

## Practice · Trace a renamed import

A file exports a named function called round and a default formatter. A consumer imports the default as money and the named function as nearest. List the two local names. Then rename the exported function to roundPrice. Which line must change in the consumer?

<details>
<summary>Walk through the result</summary>

The consumer knows money and nearest. Write `import money, { roundPrice as nearest } from "./prices.js"` after renaming the export. The default can keep its local name. An import that only describes the result belongs in `import type` and cannot be called at runtime.

</details>
