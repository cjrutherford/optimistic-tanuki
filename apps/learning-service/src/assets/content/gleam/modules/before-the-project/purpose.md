# Why Gleam keeps the original score

## Why learn Gleam?

Two volunteers keep score. One changes a paper total while the other is checking a disputed round. Which total was used? One way to avoid confusion is to keep the original slip and write a new slip for each calculation. Everyone can retrace the steps.

Gleam takes this idea seriously. Values are immutable, meaning the value you started with stays as it was. Functions take values and produce results. You build a program by passing those results along. This is the heart of the functional style we will practice. When a score might be missing or invalid, you can represent each outcome separately and have a checker help you remember the possibilities.

Gleam aims for reliable programs with a small set of rules. It can run on the Erlang virtual machine, a system built to support many independent tasks, or through JavaScript. That makes it useful for services with many conversations happening at once. The cost for a beginner is learning to follow new values instead of imagining a single total being overwritten. Start with one scoreboard. See the [Gleam tour](https://tour.gleam.run/) for more examples.

## How this program runs

A program is a set of instructions. The text you write is called source code. The rules for writing it are called syntax. Think of the difference between putting a question mark at the end of a sentence and understanding the question. A computer needs the punctuation to make sense before it can carry out your request.

We choose the JavaScript route. The Gleam compiler checks your file and translates it into JavaScript. Node.js is the program that runs that JavaScript on your computer. You only need to write Gleam. The run command below tells Gleam which translation to use and starts the result.

You can work through this page on paper. Cover the expected output, follow the instructions with your finger and write down what you think will appear. The quiz checks your reasoning. Running the example is a separate experiment on your computer.

## Read the syntax

Read this tiny program as three requests. Bring in a tool for writing messages. Show where the work starts. Display a round label. The blank line gives the reader a pause between preparation and action.

| Look for              | Say it in everyday words                                                                                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `import gleam/io`     | Bring in a collection of tools called a module. The slash is part of its location. io is short for input and output.                                                                                  |
| `pub fn main()`       | Define a function, a named group of instructions. pub lets code outside this module see it. fn introduces the function. main is the starting point and the empty parentheses mean it takes no inputs. |
| `{ }`                 | Everything between the matching braces belongs to the function. The spaces at the left help you see that group.                                                                                       |
| `io.println("Ready")` | Use the dot to select println from io. Parentheses supply its input. Quotes mark the text. println writes the message and starts a new line.                                                          |

## Give the scorer a signal

Before we keep totals we want to know that the display works. Send one word to it. Notice that importing a tool and using a tool happen on different lines.

## Run on your computer

A terminal is a window where you type commands and press Enter. Commands act in the folder the terminal currently has open. Start in an empty folder you can find again. A text editor is where you write the program. Keep the terminal and editor side by side.

Install [Gleam](https://gleam.run/getting-started/installing/) and Node.js. Check `gleam --version` and `node --version`. These examples use Gleam 1.19.2 with the JavaScript target. In a terminal run `gleam new practice`, then `cd practice`. Stay beside gleam.toml and allow the first run to download dependencies.

Create `src/practice.gleam` in your editor. Use the exact spelling, including the ending after the dot. Copy only the program into the file and save it as plain text. The command goes in the terminal. The expected output is what you look for afterwards.

If the terminal says a command is missing, check the installation in that terminal. If it cannot find the file, compare the open folder and filename with the ones above. If it points to a line of code, start with the first message and check the punctuation on that line and the one above it.

```gleam
import gleam/io

pub fn main() {
  io.println("Ready")
}
```

Run `gleam run --target javascript` from the project folder.

## Predict before you run

Will importing io print anything on its own? How many scoreboard messages should appear?

<details>
<summary>Check the reasoning</summary>

The import makes the tool available. Only one instruction uses it, so you get one message.

</details>

### Expected output

```text
Ready
```

## Follow the message

The project command created a folder called practice. The `src` folder inside it holds the source files. Replace the example in practice.gleam. Run the command from the practice folder, one level above src. You may see messages about compiling or downloading tools before your own output.

Start reading inside main. The part before the dot tells you where the tool came from. The part after it tells you which action to take. The text between quotes is the message. Those are three different jobs in a single line.

## Try a change

Add `io.println("Begin")` directly below the first message. Then remove just the import line and try again.

<details>
<summary>Compare your result</summary>

The first edit gives two lines in order. Without the import the compiler cannot find the module named io in this file. Restore the import above main.

</details>
