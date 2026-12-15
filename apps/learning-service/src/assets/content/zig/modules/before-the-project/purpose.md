# Why Zig makes you spell things out

## Why learn Zig?

A door counter has one job. When someone enters a hall, show how many places remain. Suppose the display says zero and the sensor sends another entry. Should the counter show minus one, stop with an error or refuse the entry? A computer needs someone to choose. In a small device even the amount of space available for the counter may be fixed.

Zig is a systems language. People use it for software close to the machine, where the cost of an operation, the space a number takes up and what can fail matter. Its guiding idea is that a reader should be able to see important work where it happens. When a program needs extra memory, you can choose where that memory comes from. When a request can fail, the code can say how to respond.

That control has a price. You will write down details that a spreadsheet chooses for you. In return you can ask precise questions. Can this number ever be negative? Can the machine hold its largest possible value? Who deals with a full room? We will meet those questions in that order. See the [Zig overview](https://ziglang.org/learn/overview/) for the wider design.

## How this program runs

A program is a set of instructions. The text you write is called source code. The rules for writing it are called syntax. Think of the difference between putting a question mark at the end of a sentence and understanding the question. A computer needs the punctuation to make sense before it can carry out your request.

The Zig compiler is a translator. It checks the source, turns it into instructions for your machine and, with `zig run`, starts the program. A mistake it can see while translating can prevent the program from starting. A mistake in your seating policy can still produce a perfectly runnable program.

You can work through this page on paper. Cover the expected output, follow the instructions with your finger and write down what you think will appear. The quiz checks your reasoning. Running the example is a separate experiment on your computer.

## Read the syntax

Start with the single instruction we care about. We want a message saying Open. Zig keeps tools for common jobs in a collection called the standard library. The first line gives that collection a short name. The middle line marks the starting point. Read the indented line as the job itself.

| Look for                      | Say it in everyday words                                                                                                                                                                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `const std = @import("std");` | Bring in the standard library. The text in quotes identifies it. The name on the left is our handle for it. The @ marks a built-in instruction. The semicolon ends this instruction.                              |
| `pub fn main() void`          | Define a named group of instructions, a function. pub makes it visible outside this file. fn means function. main is where execution begins. Empty parentheses mean no inputs. void means no result to hand back. |
| `{ }`                         | The opening brace starts the group. The closing brace ends it. Indentation helps your eye follow the group.                                                                                                       |
| `std.debug.print`             | Follow each dot one step. Start with the library, select the debugging tools, then select the tool that writes a message.                                                                                         |
| `("Open\n", .{})`             | Parentheses supply two inputs, separated by a comma. First comes the message. Then comes an empty bundle of extra values. We will put something there soon.                                                       |

## Your first instruction

A sign can display a message even before we have a working sensor. Put `Open` between straight double quotes so Zig treats the letters as text. The pair `\n` inside the quotes means “move to the next line.” It uses one backslash. The ending `);` closes the inputs and finishes the instruction.

## Run on your computer

A terminal is a window where you type commands and press Enter. Commands act in the folder the terminal currently has open. Start in an empty folder you can find again. A text editor is where you write the program. Keep the terminal and editor side by side.

Install [Zig](https://ziglang.org/learn/getting-started/) and check `zig version`. These examples use 0.15.2. Create an empty folder and open a terminal there. Zig prints debug messages to standard error, so look in the terminal even when a redirected output file is empty.

Create `main.zig` in your editor. Use the exact spelling, including the ending after the dot. Copy only the program into the file and save it as plain text. The command goes in the terminal. The expected output is what you look for afterwards.

If the terminal says a command is missing, check the installation in that terminal. If it cannot find the file, compare the open folder and filename with the ones above. If it points to a line of code, start with the first message and check the punctuation on that line and the one above it.

```zig
const std = @import("std");

pub fn main() void {
    std.debug.print("Open\n", .{});
}
```

Run `zig run main.zig` from the project folder.

## Predict before you run

Will the sign include the quotes or a letter n? Which part of the file makes it write anything at all?

<details>
<summary>Check the reasoning</summary>

Only the four letters appear. The backslash changes how Zig reads the n. The print instruction does the writing. Importing the library just makes the tool available.

</details>

### Expected output

```text
Open
```

## Follow the message

The computer enters `main`, writes four letters and moves the cursor down. It reaches the closing brace and finishes. The quotes tell Zig where the text begins and ends. They stay in the file. The characters inside them reach the sign.

Why the empty `.{}`? Think of printing a form. The first input is the wording on the form. The second supplies any missing answers. This form has no blanks, so the bundle is empty. Keeping these jobs separate lets Zig check that a form and its supplied answers agree.

## Try a change

Copy the print line directly below itself inside the braces. Change the second message to `Closed`. Then remove only the first `\n`.

<details>
<summary>Compare your result</summary>

First you get two lines in order. After the edit you get `OpenClosed` on one line. Each print starts where the previous one left the cursor.

</details>
