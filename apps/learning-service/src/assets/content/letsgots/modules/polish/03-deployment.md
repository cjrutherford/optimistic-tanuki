# TypeScript Deployment

Deploying TypeScript projects requires a build step. Here are the patterns for production-ready deployments.

## Build Process

```bash
# Compile TypeScript to JavaScript
npx tsc

# Or use a bundler (Vite, esbuild, etc.)
npm run build
```

## Production tsconfig

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "CommonJS",
    "outDir": "./dist",
    "declaration": false,
    "sourceMap": true,
    "removeComments": true,
    "strict": true,
    "noEmit": false
  },
  "include": ["src"],
  "exclude": ["**/*.test.ts", "**/*.spec.ts"]
}
```

## Docker with TypeScript

```dockerfile
# Multi-stage build
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package*.json ./
RUN npm ci --production
CMD ["node", "dist/index.js"]
```

## Environment Configuration

```typescript
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  PORT: z.string().transform(Number),
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
});

// Validate at startup — fail fast if misconfigured
export const env = envSchema.parse(process.env);
```

## Performance: Path-Based Code Splitting

```typescript
// Lazy load heavy modules
const { runAnalysis } = await import('./analysis');
```

## Summary

TypeScript deployment is straightforward: compile, bundle, and ship. Use multi-stage Docker builds for efficient container images and validate environment configuration at startup.

## Independent project · Build a typed import report

Accept a list of unknown values. A valid entry has a nonempty string id and a nonnegative integer count. Represent success and rejection as a discriminated union. Report the accepted total and the positions of rejected entries. Keep parsing in one module and formatting in another.

### Run locally

In an empty folder create report.ts and main.ts. Compile with `tsc --strict --noUncheckedIndexedAccess --target ES2022 --module commonjs --outDir dist main.ts`, then run `node dist/main.js`. Use a local TypeScript installation and Node in a CommonJS project.

### Write these checks first

Try a valid count of zero, a string containing "3", null and a valid count of 4. Expect a total of 4 and rejected positions 1 and 2, counting from zero. Empty input must return zero and no positions.

<details>
<summary>Review the design after your first attempt</summary>

Check for null before inspecting properties. Narrow the count to a number before calling Number.isInteger. Keep rejected positions separate from accepted totals. An assertion that merely casts input to the desired type can make compilation pass while the null case crashes.

</details>

### Explain your result

Replace the successful count with a negative one. The rejected list should grow and the total should fall to zero. Explain why checking only the final total cannot detect rejection of a valid zero.

## Check your understanding

The build passes but the service has no database address. When should you discover that?

<details>
<summary>Compare your answer</summary>

Validate required settings at startup, before accepting traffic. Stop with a message naming the missing setting and keep its value out of the logs.

</details>
