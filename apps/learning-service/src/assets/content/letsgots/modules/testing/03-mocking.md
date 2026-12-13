# Mocking in TypeScript

Mocking replaces real dependencies with controlled fakes. Vitest provides built-in mocking with full TypeScript support.

## Basic Mocking

```typescript
import { vi, describe, it, expect } from 'vitest';

// Mock a module
vi.mock('./api', () => ({
  fetchUser: vi.fn().mockResolvedValue({ id: '1', name: 'Alice' }),
}));

import { fetchUser } from './api';

it('uses mocked fetchUser', async () => {
  const user = await fetchUser('1');
  expect(user.name).toBe('Alice');
  expect(fetchUser).toHaveBeenCalledWith('1');
});
```

## Type-Safe Mocks

```typescript
import { vi } from 'vitest';

interface EmailService {
  send(to: string, subject: string, body: string): Promise<void>;
}

// Creates a fully typed mock
const mockEmailService: EmailService = {
  send: vi.fn().mockResolvedValue(undefined),
};

// TypeScript ensures you only call real methods
mockEmailService.send('alice@example.com', 'Hello', 'Body');
```

## Spying

```typescript
const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

myFunction();

expect(consoleSpy).toHaveBeenCalledWith('expected message');
consoleSpy.mockRestore();
```

## Summary

Vitest's mocking APIs are fully typed — TypeScript catches incorrect mock implementations before your tests even run.

## Practice · Catch a duplicate notification

A checkout calls send after saving an order. Make the first save reject and the second resolve. Predict how often send should run, and decide what to assert besides the number of calls.

<details>
<summary>Walk through the result</summary>

Check zero calls after the rejection, then exactly one with the saved order id after the retry. Checking only the final count misses an early send followed by silence. Reset the fake between tests and restore spies so the next test starts with ordinary behavior.

</details>
