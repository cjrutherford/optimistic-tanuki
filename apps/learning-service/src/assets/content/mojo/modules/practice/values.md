# Move values across the boundary

A Python list can hold values calculated in Mojo. Python.list creates the list and append adds one value. The statistics module computes the middle value after ordering the readings.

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

## Try a change

Add a fourth reading of 16. Compare with Python using statistics.median([12, 7, 20, 16]).

<details>
<summary>Compare your result</summary>

Both return 14.0, the mean of the two middle values. An empty list has no median, so check for data before calling.

</details>
