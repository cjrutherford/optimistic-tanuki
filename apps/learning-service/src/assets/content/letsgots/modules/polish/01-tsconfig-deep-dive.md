# tsconfig Deep Dive

`tsconfig.json` is the heart of any TypeScript project. Understanding its options lets you fine-tune type checking to your needs.

## Read the syntax

The compiler reads the JSON properties under compilerOptions before checking source files. The target controls the version of JavaScript syntax emitted. The module option controls how module syntax is handled. Neither installs runtime APIs.

Toggle one check at a time on a small example and compare diagnostics. To see the resolved configuration when a project extends a shared file, run `tsc --showConfig` from the project directory.

## Key Compiler Options

```json
{
  "compilerOptions": {
    // Target JavaScript version
    "target": "ES2022",

    // Module system
    "module": "ESNext",
    "moduleResolution": "bundler",

    // Strictness
    "strict": true, // enables all strict checks
    "noImplicitAny": true, // no implicit any
    "strictNullChecks": true, // null/undefined are separate types
    "strictFunctionTypes": true, // stricter function compatibility
    "noUncheckedIndexedAccess": true, // array[i] returns T | undefined

    // Code quality
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,

    // Output
    "outDir": "./dist",
    "declaration": true, // generate .d.ts files
    "sourceMap": true,
    "noEmit": false
  }
}
```

## Project References

Split large projects into smaller pieces:

```json
// tsconfig.json (root)
{
  "references": [{ "path": "./packages/core" }, { "path": "./packages/api" }, { "path": "./packages/ui" }]
}
```

## `noUncheckedIndexedAccess`

A highly recommended strict option:

```typescript
// Without noUncheckedIndexedAccess:
const arr: string[] = [];
const value = arr[0]; // string — but could be undefined!

// With noUncheckedIndexedAccess:
const value = arr[0]; // string | undefined — honest!
if (value !== undefined) {
  console.log(value.toUpperCase()); // safe
}
```

## Summary

Master your tsconfig to get the most from TypeScript. Start strict and only loosen options for very specific reasons.

## Practice · Read an array safely

Turn on strictNullChecks and noUncheckedIndexedAccess. A function returns the first string in an array, uppercased. Predict the diagnostic when the input might be empty. Choose a return type that preserves absence.

<details>
<summary>Walk through the result</summary>

The first element can be undefined. Use `return names[0]?.toUpperCase()` and let callers handle a missing result. Test an empty array and a single empty string separately. Adding a non-null assertion would silence the diagnostic but leave the empty-array crash.

</details>
