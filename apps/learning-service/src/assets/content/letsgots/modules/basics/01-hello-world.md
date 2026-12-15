# Hello World in TypeScript

## Why learn TypeScript?

TypeScript lets a team describe what JavaScript code expects before it runs. Imagine a function that greets a customer. The user interface has a name, a number and a date. If the function requests a string, the editor can warn when you accidentally pass the number. It can also show every call that needs attention when the function changes.

TypeScript usually checks an object by its shape. A function that needs a string field named name can work with objects from different sources as long as they provide that field. This works well with JavaScript libraries and gradual migration. The trade-off is that the checker can only use the information it has. Incoming JSON still needs validation.

## How this program runs

Start with a .ts file. A type checker reads the declarations and follows the values through expressions. In a conventional build, a compiler or bundler removes type-only syntax and emits JavaScript. A browser or Node.js then executes that JavaScript. This course’s runner uses a compiler followed by Node.js.

Keep the two jobs separate in your head. Checking can report an incorrect call. Emitting can still produce JavaScript unless your build stops on diagnostics. At execution time the annotation itself is gone. A JavaScript caller cannot see a TypeScript interface to enforce it.

## What is TypeScript?

TypeScript is a **statically typed superset of JavaScript** developed by Microsoft. You can bring JavaScript into a TypeScript project gradually. Valid JavaScript can still produce type errors. Compare these two versions in separate files, since they define the same function.

```typescript
// JavaScript
function greet(name) {
  return 'Hello, ' + name;
}

// TypeScript – same code, but with a type annotation
function greet(name: string): string {
  return 'Hello, ' + name;
}
```

## Read the syntax

| In the program                         | How to read it                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `function greet(name: string): string` | Name the function greet. The first colon says what the argument must be. The second says what the function returns.       |
| `{ }`                                  | Group the statements in the body. Defining the function does not call it.                                                 |
| `return 'Hello, ' + name;`             | Join two strings and give the resulting string back to the caller. The semicolon ends the statement.                      |
| `greet("Ada")`                         | Call the function with a string literal. A literal is a value written directly in the source. The result is "Hello, Ada". |

## Predict before you run

In the typed version try `greet(42)`. Then imagine removing the annotations and calling the resulting JavaScript. Why can one tool object while the other still produces a greeting?

<details>
<summary>Check the reasoning</summary>

The checker compares number with string and flags the call. JavaScript string concatenation converts the number to text. That accidental conversion can hide an error, especially if a later version of greet calls a string method on the argument.

</details>

Further reading in the [language documentation](https://www.typescriptlang.org/docs/handbook/typescript-from-scratch.html).

The type annotation `: string` tells TypeScript that `name` must be a string and that the function returns a string. If you accidentally pass a number, the type checker reports the mismatch. A build must be configured to stop on errors if you want to prevent execution.

## Your First Program

```typescript
console.log('Hello, TypeScript!');
```

Run it and you'll see:

```
Hello, TypeScript!
```

Looks familiar? That's the point. TypeScript doesn't change how you write JavaScript — it just adds a safety layer.

## Why TypeScript?

### 1. Catch Errors Early

```typescript
function double(n: number): number {
  return n * 2;
}

double('5'); // ❌ Error: Argument of type 'string' is not assignable to parameter of type 'number'
double(5); // ✅ Returns 10
```

### 2. Better IDE Support

With type information, editors like VS Code can:

- **Auto-complete** method names and properties
- **Show inline documentation** for functions
- **Refactor safely** across your entire codebase

### 3. Self-Documenting Code

```typescript
// What does this do?
function process(x, y) { ... }

// Much clearer:
function processOrder(orderId: string, quantity: number): Order { ... }
```

## TypeScript vs JavaScript: The Journey

If you're coming from JavaScript, think of TypeScript as **JavaScript with a spell checker**. Your existing JS knowledge transfers completely — you're just adding type annotations where helpful.

```typescript
// These are all valid TypeScript:
const name = 'Alice'; // inferred as string
const age: number = 30; // explicit annotation
const scores: number[] = [95, 87, 72]; // typed array
```

## Compiling TypeScript

TypeScript code (`.ts` files) must be compiled to JavaScript before it can run in a browser or Node.js:

```bash
# Turn strict on before you write anything
# (tsc --init writes a tsconfig.json with "strict": true)

# Compile a single file
npx tsc hello.ts

# Or use tsx to run directly (like ts-node):
npx tsx hello.ts
```

In the Practice editor, use **Run** to see the output of your program. Use **Submit** when you want to check it against the exercise requirements.

## Turn On Strict Mode First

Every example in this course assumes `"strict": true` in your `tsconfig.json`.
That single flag is what makes TypeScript worth using, and without it a lot of
what follows will silently not apply to your code.

```json
{
  "compilerOptions": {
    "strict": true,
    "target": "ES2022",
    "module": "NodeNext"
  }
}
```

The part that matters most is `strictNullChecks`, which `strict` turns on. With
it off, `null` and `undefined` belong to every type, so this compiles and then
crashes at runtime:

```typescript
function greet(name: string) {
  return 'Hello, ' + name.toUpperCase();
}

greet(null); // strict: a compile error. Non-strict: a crash.
```

With strict on, the compiler makes you say when something might be missing, and
then makes you handle it. Almost every guarantee this course describes depends
on it.

There is a full lesson on `tsconfig.json` and on strict mode near the end of
the course. This is the one setting worth turning on before you understand it.

## Key Concepts to Remember

- TypeScript = JavaScript + Types
- Types are optional but highly recommended
- TypeScript catches errors at **compile time**, not runtime
- All JavaScript is valid TypeScript
- TypeScript compiles to clean JavaScript

## Summary

You've taken your first step into TypeScript! In the next lesson, you'll explore variables and the TypeScript type system in depth.

**Try it:** Change the greeting in the Practice editor and predict what will appear. Run the program and compare the result with your prediction. Examples in the reading are for reference. Some are fragments that need the rest of a project to run.
