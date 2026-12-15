# Independent project · Audit a shipment batch

Build a batch report for box counts -1, 0, 1, 2 and 3. Reject negative counts, keep zeros, and calculate units using six per box. Print the rejection count and the median of the accepted totals. If there are no accepted values, print empty instead of calling statistics.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.mojo`. Let’s Go grades the quiz below. Your program runs locally.

<details>
<summary>Show a reference implementation</summary>

```mojo
from std.python import Python

def main() raises:
    var stats = Python.import_module("statistics")
    var values = Python.list()
    var accepted: Int = 0
    var rejected: Int = 0
    for n in range(-1, 4):
        if n < 0:
            rejected += 1
            continue
        values.append(n * 6)
        accepted += 1
    print(rejected)
    if accepted == 0:
        print("empty")
    else:
        print(stats.median(values))
```

Run `mojo main.mojo` from the project folder.

### Expected output

```text
1
9.0
```

</details>

## Read the syntax

The less-than comparison inside if is the rejection rule. `continue` skips every remaining statement in this iteration, including the append and accepted count. Omitting it lets a negative value count as both rejected and accepted.

In `if accepted == 0:`, two equals signs compare values. The colon opens the branch that handles empty input. The else branch is the only place where a median exists. Keep the Python call there so it never runs on an empty list.

## Try a change

Try range(-3, 0), then range(0, 1). Reproduce the ordinary case in Python using statistics.median([0, 6, 12, 18]).

<details>
<summary>Compare your result</summary>

The first run reports 3 and empty. The second reports 0 and 0. The ordinary median is halfway between 6 and 12. Dropping a valid zero would raise the median to 12.

</details>
