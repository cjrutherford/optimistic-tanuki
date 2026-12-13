# How Mojo works with Python · Compare two entry points

## Why learn Mojo with Python?

Mojo is a compiled language for work where you want Python-like notation and control over how computations run. A useful starting question is which part of a task should run as typed Mojo code and which part already has a suitable Python library. In this course, multiplication and validation live in Mojo. Python supplies operations such as reading JSON and calculating a median.

Familiar spelling can hide different rules. A Python name may refer to an integer and later a string. A Mojo variable declared Int has a fixed type. That constraint gives the compiler information for checking and optimizing the calculation. It also means a Python script may need changes before it is valid Mojo.

## How this program runs

In the same activated environment, first run `python -c "print(3 * 4)"`. Python executes that snippet at the top level. The Mojo tool compiles the file below and invokes main. A binding inside main belongs to that call. When the function finishes, its local names go out of scope.

The first program uses only Mojo operations. Later, Python.import_module asks a Python interpreter to load a module. Objects returned by that module follow Python rules. A misspelled Python attribute can therefore fail when the program runs even after Mojo has compiled successfully. The cost of crossing that boundary matters when you repeat it in a tight loop.

## Run on your computer

If you completed the opening module, keep the same folder and tools. Replace the previous program with this one. The setup below is for readers starting here.

Create a Python 3.13 virtual environment with `python3.13 -m venv .venv`. On Linux or macOS activate it with `source .venv/bin/activate`, then run `python -m pip install mojo==1.2.0`. Check `mojo --version` in that same terminal. This course uses [Python from Mojo](https://mojolang.org/docs/manual/python/). Keep the environment active for every lesson.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

```mojo
def main():
    var boxes: Int = 3
    print(boxes * 4)
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
12
```

## Read the syntax

| In the program       | How to read it                                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `def main():`        | Define the entry function. The empty parentheses mean there are no parameters. The colon introduces an indented body.      |
| `var boxes: Int = 3` | Declare a local variable. The colon here attaches a type to the name. The equals sign supplies its initial value.          |
| `boxes * 4`          | Read the stored integer and multiply it by four. The star is an arithmetic operator here.                                  |
| `print(boxes * 4)`   | Evaluate the expression first, then pass its result as the argument to print. The indentation keeps this call inside main. |

## Trace the example

Keep the two terminals in the same environment. Use python --version and mojo --version after activation. If Python runs but the shell cannot find mojo, check that the current terminal has activated the environment in which you installed it. Indentation places print inside main.

## Predict before you run

Try replacing the initial integer with the quoted text "3". Before compiling, decide whether the problem is the print call or the declaration.

<details>
<summary>Check the reasoning</summary>

The declaration promises an Int but supplies text. The compiler can object before print would execute. Compare that with the Python expression `"3" * 4`, which repeats text. Agreement on the original result did not establish identical language rules.

</details>

Further reading in the [language documentation](https://mojolang.org/docs/manual/).

## Try a change

Run both versions with five boxes.

<details>
<summary>Compare your result</summary>

Both print 20. If Python reports a syntax error at var, check that you used mojo for the .mojo file.

</details>
