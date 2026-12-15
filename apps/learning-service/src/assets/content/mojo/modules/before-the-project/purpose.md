# Why combine Python and Mojo?

## Why learn Mojo with Python?

Imagine packing food boxes. A volunteer writes “multiply the number of boxes by the items per box.” Anyone can check that instruction. Now imagine doing the calculation for millions of orders alongside an existing Python program. You want the rule to stay readable, and you want control over how the machine repeats it.

Python values readability, simplicity and making intentions explicit. For example, `print("Ready")` names the action and puts the exact message next to it. A reader can often see the steps of a calculation without knowing how the computer stores each number. That makes it easy to sketch an idea and share it. Python also has libraries, collections of ready-made tools for jobs like reading files.

Mojo asks how much of that style we can keep while giving a compiler more information about the work. People use it for numerical code where the way data is stored and processed can matter a great deal. One practical division of labor is to use Python to read an order file and Mojo to work through the quantities. Moving information between them also costs time. A four-box example teaches the mechanics. Measuring a real workload is how you decide whether the extra complexity pays off. See [Mojo’s Python integration guide](https://mojolang.org/docs/manual/python/).

## How this program runs

A program is a set of instructions. The text you write is called source code. The rules for writing it are called syntax. Think of the difference between putting a question mark at the end of a sentence and understanding the question. A computer needs the punctuation to make sense before it can carry out your request.

In a Python file, `print("Ready")` can stand on a line by itself. Python reads and runs that file through its interpreter, a program that carries out Python instructions. In our Mojo files a compiler checks and translates the program, then execution starts in a named section called main. The familiar print line will sit inside that section. A Python package becomes involved only when we explicitly bring one in later.

You can work through this page on paper. Cover the expected output, follow the instructions with your finger and write down what you think will appear. The quiz checks your reasoning. Running the example is a separate experiment on your computer.

## Read the syntax

Read the outline as “here is a job called main, and here is what the job does.” A reusable job is called a function. Defining one tells the computer what to do when the job starts.

| Look for         | Say it in everyday words                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| `def main()`     | def introduces the definition. main is the starting job. Empty parentheses mean this job asks for no input values. |
| `:`              | The colon at the end of the line announces the instructions that belong to this job.                               |
| `print("Ready")` | Indent this line four spaces. print writes a line. Parentheses contain the input. Quotes mark the text to display. |

## Try the same message in two languages

If you have Python available, put the single line `print("Ready")` at the left edge of a file called `label.py`. After activating the environment below, run `python label.py` in the terminal. Expect the single word Ready. Now find the identical instruction in the Mojo program. The lines around it explain where the work starts.

## Run on your computer

A terminal is a window where you type commands and press Enter. Commands act in the folder the terminal currently has open. Start in an empty folder you can find again. A text editor is where you write the program. Keep the terminal and editor side by side.

Create a Python 3.13 virtual environment with `python3.13 -m venv .venv`. On Linux or macOS activate it with `source .venv/bin/activate`, then run `python -m pip install mojo==1.2.0`. Check `mojo --version` in that same terminal. This course uses [Python from Mojo](https://mojolang.org/docs/manual/python/). Keep the environment active for every lesson.

Create `main.mojo` in your editor. Use the exact spelling, including the ending after the dot. Copy only the program into the file and save it as plain text. The command goes in the terminal. The expected output is what you look for afterwards.

If the terminal says a command is missing, check the installation in that terminal. If it cannot find the file, compare the open folder and filename with the ones above. If it points to a line of code, start with the first message and check the punctuation on that line and the one above it.

```mojo
def main():
    print("Ready")
```

Run `mojo main.mojo` from the project folder.

## Predict before you run

How many times does the word Ready appear when you run only the Mojo file? Does the Python file run too?

<details>
<summary>Check the reasoning</summary>

Once. The Mojo command starts main in this file. Having a Python file beside it does not connect the programs.

</details>

### Expected output

```text
Ready
```

## Follow the message

When main starts, it reaches the indented instruction and writes Ready. The quote marks separate your message from the commands. Parentheses after main are empty because no one hands it a message. Parentheses after print contain a message because print needs something to show.

The two files share a line of syntax. They use different tools. The `.py` and `.mojo` endings help you keep track of which tool to use. Later we will cross that boundary deliberately by asking Mojo to call Python.

## Try a change

Add `print("Packed")` on the next line, aligned with the first print. Then try moving both lines to the left edge, leaving main empty.

<details>
<summary>Compare your result</summary>

The aligned version writes Ready and then Packed on separate lines. Removing the spaces leaves the definition without its required body. Restore four spaces before each print.

</details>
