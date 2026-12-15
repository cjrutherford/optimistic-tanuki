# Why Nim cares about the shape of a page

## Why learn Nim?

Imagine you are leaving instructions for a friend who checks a greenhouse every morning. “Read the temperature. If it is below five degrees, cover the plants.” You can see at a glance which action depends on the weather. Would the same rule still be obvious in a computer program?

Nim tries to keep that clarity while producing programs that run directly on a computer. It borrows a useful idea from Python. The space at the start of a line can show which instructions belong together. It also checks the kinds of values you use before the program starts. A name can look simple on the page while still carrying a precise rule about what can go there.

This combination appeals to people writing small tools as well as software where speed and memory matter. There is a trade-off. You need a translation step, and lining up instructions is part of getting the answer right. We will use a greenhouse log to see what each choice buys us. Explore the [Nim language introduction](https://nim-lang.org/) for more background.

## How this program runs

A program is a set of instructions. The text you write is called source code. The rules for writing it are called syntax. Think of the difference between putting a question mark at the end of a sentence and understanding the question. A computer needs the punctuation to make sense before it can carry out your request.

For this course Nim reads your file, checks it and writes an intermediate version in a language called C. A second translator, the C compiler, turns that into a program the computer can run. You only write Nim. The run command asks the tools to handle both translations and start the result.

You can work through this page on paper. Cover the expected output, follow the instructions with your finger and write down what you think will appear. The quiz checks your reasoning. Running the example is a separate experiment on your computer.

## Read the syntax

Begin with a one-line log entry. A log is a written record of what happened. Read the line from left to right as a verb followed by the words to display.

| Look for            | Say it in everyday words                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `echo`              | Write the following value to the terminal, then move to a fresh line.                                        |
| `"Greenhouse"`      | The straight quotes mark the beginning and end of a piece of text, called a string.                          |
| `echo "Greenhouse"` | The space separates the action from its input. Nim allows this way of calling an action without parentheses. |

## Write one log entry

The sentence “show the word Greenhouse” contains two different jobs. One word directs the computer. Another word is meant for the person reading the log. The quotes draw the boundary. Begin at the left edge of the file.

## Run on your computer

A terminal is a window where you type commands and press Enter. Commands act in the folder the terminal currently has open. Start in an empty folder you can find again. A text editor is where you write the program. Keep the terminal and editor side by side.

Install [Nim](https://nim-lang.org/install.html) and check `nim --version`. These examples use Nim 2.2.4 and a C compiler. Work in an empty folder. The c command compiles the file and -r runs the result. Keep indentation consistent inside each block.

Create `main.nim` in your editor. Use the exact spelling, including the ending after the dot. Copy only the program into the file and save it as plain text. The command goes in the terminal. The expected output is what you look for afterwards.

If the terminal says a command is missing, check the installation in that terminal. If it cannot find the file, compare the open folder and filename with the ones above. If it points to a line of code, start with the first message and check the punctuation on that line and the one above it.

```nim
echo "Greenhouse"
```

Run `nim c -r --hints:off main.nim` from the project folder.

## Predict before you run

Which of the words in the file will a gardener see? Will there be quotes around it?

<details>
<summary>Check the reasoning</summary>

Only Greenhouse appears. The quotes helped the translator work out what was text.

</details>

### Expected output

```text
Greenhouse
```

## Follow the message

The computer reaches `echo`, takes the text between the quotes and writes it. The line ends there. You supply no special punctuation to finish this instruction. Nim also accepts `echo("Greenhouse")`. The parentheses wrap the input and are useful when one action supplies a value to another.

Try reading `echo "echo"` aloud. The first echo is a request to write. The second is the four letters you want to see. A word changes jobs depending on where it appears.

## Try a change

Add `echo "North bed"` on the next line, starting directly under the first echo. Then remove the quotes around Greenhouse.

<details>
<summary>Compare your result</summary>

You get two lines in order. Without quotes Nim looks for something named Greenhouse. We have never given that name a meaning, so the check fails. Put the quotes back before continuing.

</details>
