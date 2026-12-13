# Read a structured Python result

Python’s json module turns a string into Python objects. The order of operations matters. Decode the object, select the list under the units key, then pass that list to statistics. Taking the mean of the outer dictionary would operate on its keys.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

```mojo
from std.python import Python

def main() raises:
    var json = Python.import_module("json")
    var stats = Python.import_module("statistics")
    var report = json.loads("{\"units\": [6, 12, 18]}")
    print(stats.mean(report["units"]))
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
12
```

## Read the syntax

In `json.loads`, loads takes a string of JSON text. The backslashes around the inner quotes keep the Mojo string open. Python receives JSON containing ordinary quotes around the key. The name json refers to the module loaded earlier, while report refers to the decoded object.

Square brackets in `report["units"]` look up a key. Parentheses in `stats.mean(...)` call a function with the selected value. Trace those operations separately. If key lookup fails, the mean function never receives an argument.

## Try a change

Change the key in the data to counts. Run once before updating the lookup. Then fix the lookup and append 24 to the input list.

<details>
<summary>Compare your result</summary>

The old lookup fails because units is absent. After both keys agree the mean is 15. A missing key and an empty list require different decisions from the caller.

</details>
