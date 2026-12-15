# Popular TypeScript Libraries

The TypeScript ecosystem includes many well-typed libraries that enhance productivity.

## tRPC — End-to-End Type Safety

```typescript
import { initTRPC } from '@trpc/server';
import { z } from 'zod';

const t = initTRPC.create();

const appRouter = t.router({
  getUser: t.procedure.input(z.object({ id: z.string() })).query(async ({ input }) => {
    return await db.findUser(input.id); // typed
  }),
  createUser: t.procedure.input(z.object({ name: z.string(), email: z.string().email() })).mutation(async ({ input }) => {
    return await db.createUser(input);
  }),
});

// Client — fully typed!
const user = await trpc.getUser.query({ id: 'alice' });
```

## React Query / TanStack Query

```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';

function useUser(id: string) {
  return useQuery<User, Error>({
    queryKey: ['user', id],
    queryFn: () => fetchUser(id),
  });
}

function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateUserInput) => createUser(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });
}
```

## date-fns — Type-Safe Dates

```typescript
import { format, addDays, differenceInDays } from 'date-fns';

const formatted: string = format(new Date(), 'yyyy-MM-dd');
const future: Date = addDays(new Date(), 7);
const diff: number = differenceInDays(future, new Date());
```

## Summary

The TypeScript ecosystem is rich with well-typed libraries. Prioritize libraries with first-class TypeScript support for the best developer experience.

## Practice · Choose a cache key

Two organizations each have an invoice numbered 7. A detail view caches requests by invoice number alone. Draw the cache after switching organizations and decide what belongs in the key.

<details>
<summary>Walk through the result</summary>

Both lookups occupy the same slot. Include the organization and invoice identifiers, for example `["invoice", orgId, 7]`, and clear private cached data on sign-out. Server authorization is still required. Test the switch in both directions with different fixture amounts.

</details>

## Check your understanding

Two date libraries accept strings. How would you compare them before adding one to a project?

<details>
<summary>Compare your answer</summary>

Try a valid date, an impossible date and a date near a time-zone boundary. Compare the returned types and how each library signals invalid input. Choose the behavior your caller can handle.

</details>
