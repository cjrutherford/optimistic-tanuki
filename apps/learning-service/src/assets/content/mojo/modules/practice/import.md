# Call the Python standard library

Python.import_module returns a Python object. The call can fail, so main declares raises. The Python math module provides isqrt, the integer square root. Compare with python -c "import math; print(math.isqrt(81))".

## Trace the example

The import happens when main runs. First test Python by itself in the activated environment, then run the Mojo file. If the two disagree, check the module name and environment before changing the arithmetic. An integer square root rounds down rather than to the nearest whole number.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

```mojo
from std.python import Python

def main() raises:
    var math = Python.import_module("math")
    print(math.isqrt(81))
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
9
```

## Read the syntax

The first import and the call to import_module happen at different layers. `from std.python import Python` makes Mojo’s bridge available by name. `Python.import_module("math")` asks Python to resolve a module by a string while the program runs. The quotes are significant.

The word `raises` after main’s parameters lets a failure travel to its caller. The two dots in `math.isqrt(81)` and `Python.import_module` both select members, but math is a Python object. Try spelling isqrt incorrectly and compare when that failure appears with a misspelled Mojo variable.

## Try a change

Try 80 instead of 81.

<details>
<summary>Compare your result</summary>

The largest whole number whose square is at most 80 is 8. If the import fails, verify Python works in the activated environment and avoid a local file named math.py.

</details>
