# Type-Safe REST APIs

Building a complete REST API with TypeScript means typing the entire request/response cycle.

## Shared Types (API Contract)

```typescript
// shared/types.ts — used by both server and client
export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
  createdAt: string; // ISO string for JSON serialization
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  perPage: number;
}

export interface ApiError {
  error: string;
  code: string;
  status: number;
}
```

## Input Validation

```typescript
function validateCreateUserInput(body: unknown): CreateUserInput {
  if (typeof body !== 'object' || body === null) {
    throw new ValidationError('Body must be an object');
  }
  const { name, email } = body as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim()) {
    throw new ValidationError('name must be a non-empty string');
  }
  if (typeof email !== 'string' || !email.includes('@')) {
    throw new ValidationError('email must be valid');
  }
  return { name: name.trim(), email: email.toLowerCase() };
}
```

## OpenAPI Integration

```typescript
// Generate OpenAPI spec from TypeScript types
import { z } from 'zod';

const createUserSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  role: z.enum(['admin', 'user']).default('user'),
});

type CreateUserInput = z.infer<typeof createUserSchema>;
```

## Summary

A type-safe API means bugs are caught at compile time, not at 3 AM in production. Share types between your server and client to eliminate an entire class of integration errors.

## Practice · Distinguish a missing field from a cleared one

A PATCH operation can keep a display name, replace it, or clear it. Design JSON inputs for all three. Compare the effect of sending an empty object and sending null as the field value.

<details>
<summary>Walk through the result</summary>

An omitted field preserves the old value, a supplied string replaces it, and an explicit null can mean clear if the contract allows it. Check field presence before testing its value. Document what an empty string means and test that the client serializes each choice distinctly.

</details>

## Check your understanding

A client requests one book. How should it distinguish a missing book from an empty library?

<details>
<summary>Compare your answer</summary>

Return 404 for a missing book by ID. A successful collection request can return 200 with an empty array. The client can now show the right message for each case.

</details>
