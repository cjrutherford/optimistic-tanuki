# Project · Compare shipment sizes

Compute the units in each shipment with a Mojo function. Pass only the three totals to Python. This lets you check each calculation independently before combining them.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

```mojo
from std.python import Python

def units(boxes: Int, size: Int) -> Int:
    return boxes * size

def main() raises:
    var stats = Python.import_module("statistics")
    var totals = Python.list()
    totals.append(units(2, 6))
    totals.append(units(3, 5))
    totals.append(units(4, 6))
    print(stats.median(totals))
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
15
```

## Try a change

Replace median with mean. Cross-check by running python -c "import statistics; print(statistics.mean([12,15,24]))".

<details>
<summary>Compare your result</summary>

You should see 17 from each program. If the numbers differ, print totals before the call and compare each shipment with the Python list.

</details>
