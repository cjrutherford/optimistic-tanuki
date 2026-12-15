# Move values across the boundary

A Python list can hold values calculated in Mojo. Python.list creates the list and append adds one value. The statistics module computes the middle value after ordering the readings.

## Trace the example

The object referenced by readings belongs to Python. Three append calls fill it in insertion order. Sorting those values on paper gives 7, 12, 20, so 12 occupies the middle. The mean would be 13. A data set where the two disagree is a better check than three evenly spaced values.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

```mojo
from std.python import Python

def main() raises:
    var stats = Python.import_module("statistics")
    var readings = Python.list()
    readings.append(12)
    readings.append(7)
    readings.append(20)
    print(stats.median(readings))
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
12
```

## Read the syntax

The parentheses in `Python.list()` call a constructor to make an empty Python list. A call to `readings.append(12)` changes that list. There is no assignment because the operation updates the existing object. By contrast, `stats.median(readings)` returns a separate result.

The compiler infers the Mojo binding’s type from the bridge call. This does not give the compiler a guarantee about the types of every element stored inside the Python list. Mixing numbers with unrelated text can still fail in Python during the median calculation.

## Try a change

Add a fourth reading of 16. Compare with Python using statistics.median([12, 7, 20, 16]).

<details>
<summary>Compare your result</summary>

Both return 14.0, the mean of the two middle values. An empty list has no median, so check for data before calling.

</details>
