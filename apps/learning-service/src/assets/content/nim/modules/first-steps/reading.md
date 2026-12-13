# How Nim works · Print a temperature

## Why learn Nim?

Nim combines a compact, indentation-based notation with a compiler that checks types before a program runs. It is useful when a small data-processing utility should read like a direct set of instructions and ship as a native executable. You can begin with two lines, then introduce named procedures, records and stricter types as the data becomes harder to reason about.

Notice where the language spends punctuation. Blocks are marked by indentation. A value can reveal its own type to the compiler. When the difference between a real zero and missing data matters, you can still write a precise type that expresses it.

## How this program runs

The command `nim c -r` performs several jobs. Nim checks the program, generates C, and invokes a C toolchain to produce an executable. The -r flag runs that executable. This is why a machine can have Nim installed and still fail at the compilation step if its C tools are missing.

Top-level statements in this file run in order. No explicit main function is needed. The compiler infers the integer type from 18 and chooses how to format it for echo. Type inference means the compiler works out a type. It does not mean that every value can change type later.

## Run on your computer

If you completed the opening module, keep the same folder and tools. Replace the previous program with this one. The setup below is for readers starting here.

Install [Nim](https://nim-lang.org/install.html) and check `nim --version`. These examples use Nim 2.2.4 and a C compiler. Work in an empty folder. The c command compiles the file and -r runs the result. Keep indentation consistent inside each block.

Save this as `main.nim`. Let’s Go grades the quiz below. Your program runs locally.

```nim
let reading = 18
echo reading, " C"
```

Run `nim c -r --hints:off main.nim` from the project folder.

### Expected output

```text
18 C
```

## Read the syntax

| In the program     | How to read it                                                                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `let reading = 18` | Bind a name to the integer on the right. Use let when the binding should stay fixed, var for a variable you plan to update and const for a compile-time constant. |
| `echo`             | Call a procedure. Nim allows command-style calls without parentheses here. The same call can be written as `echo(reading, " C")`.                                 |
| `reading, " C"`    | Pass two arguments. The first looks up a name. The second is literal text, including a leading space. The comma separates them.                                   |

## Trace the example

The comma separates arguments to echo. It adds no spaces of its own. Put the space in the string so it appears exactly once. If you see a C compiler error before any program output, verify the compiler installation before changing the Nim expression.

## Predict before you run

Replace 18 with "18". The displayed line looks the same. How could you tell which version holds a number?

<details>
<summary>Check the reasoning</summary>

Try `echo reading + 1`. With an integer the result is 19. With text the compiler cannot apply integer addition. Parse a number before arithmetic, or use the string concatenation operator & when the job is joining text.

</details>

Further reading in the [language documentation](https://nim-lang.org/docs/tut1.html).

## Try a change

Print a second reading of 21 on a new line.

<details>
<summary>Compare your result</summary>

Add another echo with 21 and the unit. Reassigning reading fails because a let binding is immutable.

</details>
