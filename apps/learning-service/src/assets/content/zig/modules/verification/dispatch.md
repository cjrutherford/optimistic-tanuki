# Independent project · Assign a waiting list

Build a first-fit dispatcher. Start with rooms of 3 and 5 seats. Send each request to the first room with space. Skip zero and count a group that fits nowhere as waiting. Keep processing after rejection. Write your version before opening the reference.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

<details>
<summary>Show a reference implementation</summary>

```zig
const std = @import("std");

pub fn main() void {
    var rooms = [_]u16{ 3, 5 };
    const groups = [_]u16{ 4, 0, 6, 3, 1 };
    var waiting: usize = 0;
    for (groups) |n| {
        if (n == 0) continue;
        for (&rooms) |*left| {
            if (left.* >= n) {
                left.* -= n;
                break;
            }
        } else {
            waiting += 1;
        }
    }
    std.debug.print("{d} {d} {d}\n", .{ rooms[0], rooms[1], waiting });
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
0 0 1
```

</details>

## Read the syntax

The outer loop captures a group size by value. The inner `for (&rooms) |*left|` takes a pointer to each element so the assignment through `left.*` persists. Capturing a plain number would only give you a local copy.

Read `break` as leaving the nearest loop. The else attached to the inner for runs on normal exhaustion, including an empty room list. A break skips that else. Trace one rejection and one acceptance before adding a third room.

## Try a change

Use 2, 2, 2, 2. Explain the outcome even though the requests add up to the original capacity.

<details>
<summary>Compare your result</summary>

Expect 1 1 1. Three groups fit. The last group cannot split across rooms. A for-else block runs its else when the loop finishes without break. Check that an empty list leaves 3 5 0 and that a lone 9 leaves 3 5 1.

</details>
