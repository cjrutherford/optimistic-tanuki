# Node.js with TypeScript

Node.js and TypeScript work great together. This lesson covers setting up a type-safe Node.js project.

## Read the syntax

In `process.env.PORT`, the dots follow runtime properties. A setting might be absent, so a checked project has to handle undefined. Installing type declarations tells the checker what APIs Node provides. It cannot supply an environment variable or load a missing file.

Keep the compiler configuration and the actual module format in agreement. A successful editor lookup and a successful Node import are two separate checks.

## Project Setup

```bash
npm init -y
npm install typescript tsx @types/node --save-dev
npx tsc --init
```

```json
// tsconfig.json for Node.js
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "node16",
    "outDir": "./dist",
    "strict": true
  }
}
```

## File System Operations

```typescript
import { readFile, writeFile, readdir } from 'fs/promises';
import { join } from 'path';

async function readJsonFile<T>(filePath: string): Promise<T> {
  const content = await readFile(filePath, 'utf-8');
  return JSON.parse(content) as T;
}

interface Config {
  host: string;
  port: number;
}
const config = await readJsonFile<Config>('./config.json');
```

## Environment Variables

```typescript
function getEnvVar(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing environment variable: ${key}`);
  return value;
}

const port = parseInt(getEnvVar('PORT'), 10);
const dbUrl = getEnvVar('DATABASE_URL');
```

## Type Guards for Node APIs

```typescript
import { isNativeError } from 'util/types';

function handleError(err: unknown): string {
  if (isNativeError(err)) return err.message;
  if (typeof err === 'string') return err;
  return 'Unknown error';
}
```

## Summary

TypeScript in Node.js gives you the same safety as frontend TypeScript. Start strict and use `@types/node` for full Node.js API types.

## Practice · Parse configuration once

The environment contains PORT as text. Try missing, empty, "0", "8080" and "80x". Specify the cases that should start a server if you permit only explicit ports from 1 to 65535 and default a missing port to 3000.

<details>
<summary>Walk through the result</summary>

Accept missing as 3000 and "8080" as 8080. Reject the other three. Check for undefined before parsing. Reject non-digit input and check the numeric range. A type assertion does not convert text, and parseInt alone accepts a numeric prefix.

</details>
