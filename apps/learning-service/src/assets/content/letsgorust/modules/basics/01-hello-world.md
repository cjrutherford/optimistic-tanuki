# Hello World in Rust

## Why learn Rust?

Rust is designed for programs that need native performance and memory safety. Imagine handing a buffer to a background worker. Can the original function still change it? Could it be freed while the worker reads it? Rust makes you answer those questions in the way you pass the value.

An owned value has an owner responsible for it. Passing ownership can move that responsibility. A borrow gives temporary access. Shared references generally allow reading, while a mutable reference requires exclusive access during its use. Safe Rust checks these rules before execution. This can mean redesigning a function signature, but it prevents many lifetime errors from reaching users.

## How this program runs

Cargo manages the project and invokes the Rust compiler. Use `cargo check` for fast feedback on types and borrowing. Use `cargo run` to build and run the native executable. The standalone course runner compiles a single file with rustc, so a Cargo dependency mentioned in a lesson may require a local project.

The compiler expands macros, checks types and borrowing and generates code. Values that own resources normally release them when dropped. Rust does not require a tracing garbage collector for this. A successful build still cannot prove your arithmetic or business rules are right. Tests address those questions.

## Your First Rust Program

```rust
fn main() {
    println!("Hello, World!");
}
```

## Read the syntax

| In the program    | How to read it                                                                                                                                 |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `fn main()`       | Define the entry function. The empty parameter list accepts no arguments. With no return annotation this function returns the unit value `()`. |
| `{ }`             | Group expressions and statements into a block. A block also gives local names a scope.                                                         |
| `println!`        | The exclamation mark identifies a macro invocation. The compiler expands it and can check the format string and supplied arguments together.   |
| `"Hello, World!"` | A string literal supplies text. Here the exclamation mark inside quotes is just a character.                                                   |
| `;`               | End a statement. Leaving a final expression without a semicolon lets its value become the value of a block.                                    |

## Predict before you run

Try `println!("Hello, {}!");` with no value after the format string. When should the error appear? Then add "Ada" as the second argument.

<details>
<summary>Check the reasoning</summary>

The formatting macro sees one placeholder and no matching argument during compilation. Supplying the string makes it print Hello, Ada! at runtime. The braces inside quotes request substitution, while the braces around main delimit a block.

</details>

Further reading in the [language documentation](https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html).

This executable starts in `main`. A library instead exposes functions and types for other code to use.

## The `println!` Macro

Notice the `!` after `println` — this means it's a **macro**, not a regular function. Rust macros are powerful and work a bit differently from functions.

```rust
fn main() {
    println!("Hello, {}!", "Rustacean");  // Hello, Rustacean!
    println!("2 + 2 = {}", 2 + 2);       // 2 + 2 = 4
    println!("{:?}", vec![1, 2, 3]);      // [1, 2, 3]
}
```

The `{}` placeholder uses the `Display` trait to format values, while `{:?}` uses the `Debug` trait.

## Statements End with Semicolons

In Rust, statements must end with a semicolon (`;`). However, expressions that are used as return values should **not** have a semicolon.

```rust
fn add(a: i32, b: i32) -> i32 {
    a + b  // No semicolon — this is the return value
}
```

## Compiling and Running

Rust is a compiled language. You compile with `rustc` or `cargo build`, then run the output binary.

```bash
rustc main.rs
./main
```

> **Challenge**: Modify the starter code to print "Hello, Rustacean!" instead of "Hello, World!".

## Practice · Read the build boundary

Change the greeting, save the file and run the previously built binary before compiling again. Which greeting appears? Repeat with cargo run inside a Cargo project.

<details>
<summary>Walk through the result</summary>

The old executable still contains the earlier string. Cargo run builds changes before executing the selected binary. If the new text never appears, check the package directory and which main function the target uses.

</details>
