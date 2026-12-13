# Module Resolution

Understanding how TypeScript finds modules helps you configure projects correctly and debug import errors.

## Resolution Strategies

```json
{
  "compilerOptions": {
    "moduleResolution": "bundler" // Best for Vite, esbuild, etc.
    // "node16"   — For Node.js ESM
    // "nodenext" — For Node.js latest
    // "node"     — Legacy Node.js CJS
  }
}
```

## Path Aliases

```json
// tsconfig.json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "@components/*": ["src/components/*"],
      "@lib/*": ["src/lib/*"]
    }
  }
}
```

```typescript
// Without aliases
import { Button } from '../../../components/ui/Button';

// With aliases
import { Button } from '@components/ui/Button';
```

## Node.js vs Bundler Resolution

With `"moduleResolution": "bundler"`:

- Extensions are optional in imports
- `index.ts` files are found automatically
- Works with Vite, esbuild, webpack

With `"moduleResolution": "node16"`:

- Extensions required in ESM imports
- Strict module boundary enforcement

## Summary

Use `"moduleResolution": "bundler"` for frontend projects with Vite/webpack, and configure path aliases to keep imports clean.

## Practice · Diagnose a build that only works in the editor

A paths alias makes an import starting with @components resolve to a local folder. Type checking succeeds. After compilation, starting the emitted file reports a missing module. Inspect the emitted import before changing any compiler settings. What would you expect to find?

<details>
<summary>Walk through the result</summary>

The alias can still appear verbatim. The compiler found the file for type checking, but the runtime needs its own mapping. Try a relative import that resolves from the emitted location, or configure the bundler to resolve the alias. Verify by starting the actual artifact from a clean directory.

</details>
