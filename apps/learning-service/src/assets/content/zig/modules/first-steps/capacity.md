# How Zig works · Count open seats

## Why learn Zig?

Imagine writing a ticket counter for a small device. You need to know how many bits a count occupies, whether a calculation can fail and who pays for storage. Zig is a systems language designed to make those decisions visible in ordinary code. The cost is that you make choices another language might quietly make for you.

Look for three clues in this course. A type such as u16 states a limit. A pointer lets a function change something the caller owns. A function that can report an error says so in its return type. When you read a new function, ask what it receives, what it can change and what it promises back.

## How this program runs

The Zig compiler reads the source, resolves imports and checks the types. It can evaluate some expressions during compilation. For this example both counts are known, so the difference can be computed before the program starts. The executable still has to write the result to your terminal.

The command `zig run` builds a native executable for the machine and runs it. The two whole numbers here require no explicit heap allocation. Later, a function that needs dynamic storage can accept an allocator, a value that supplies and releases memory. A garbage collector does not decide when to free that storage for you.

## Run on your computer

If you completed the opening module, keep the same folder and tools. Replace the previous program with this one. The setup below is for readers starting here.

Install [Zig](https://ziglang.org/learn/getting-started/) and check `zig version`. These examples use 0.15.2. Create an empty folder and open a terminal there. Zig prints debug messages to standard error, so look in the terminal even when a redirected output file is empty.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

pub fn main() void {
    const seats: u16 = 12;
    const taken: u16 = 5;
    std.debug.print("{d}\n", .{seats - taken});
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
7
```

## Read the syntax

| In the program                | How to read it                                                                                                                                      |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `const std = @import("std");` | Bind the standard library to the name std. The @ prefix marks a built-in operation understood by the compiler. The semicolon ends this declaration. |
| `pub fn main() void`          | Make a function public, name it main, take no arguments and return no useful value. The braces enclose its body.                                    |
| `const seats: u16 = 12;`      | Read left to right as a fixed name, its type and its starting value. Unsigned 16-bit integers range from 0 to 65535.                                |
| `std.debug.print`             | Follow the dots from the standard library into its debugging facilities and call print.                                                             |
| `"{d}\n"`                     | Substitute a decimal integer, then start a new line. The braces are inside a string, so they describe formatting.                                   |
| `.{seats - taken}`            | Build a tuple containing the expression to format. The dot introduces an inferred literal. Its braces group arguments rather than statements.       |

## Trace the example

Read the expression from the inside out. Both inputs fit in 16 bits, and 12 minus 5 leaves 7. The format string contains one slot and the tuple supplies one value. If the terminal shows a literal backslash and n, check that the string contains a single backslash before n.

## Predict before you run

Change seats to 3 and leave taken at 5. Would you expect a negative number, a large positive number or a diagnostic? What changes if you choose a signed integer instead?

<details>
<summary>Check the reasoning</summary>

The result is known during compilation and cannot fit in u16. Zig rejects this expression. A signed type can represent minus two, but you still need to decide whether an overbooking should be accepted. A type limit and a business rule answer different questions.

</details>

Further reading in the [language documentation](https://ziglang.org/learn/overview/).

## Try a change

Set taken to 12. What happens if you try to assign to it later?

<details>
<summary>Compare your result</summary>

The difference is 0. A second assignment to a const is a compile error. Use var only for a binding you intend to change.

</details>
