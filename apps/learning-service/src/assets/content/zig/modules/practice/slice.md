# Add group reservations

## Why this step matters

Yesterday three groups arrived. Tomorrow there might be forty. A function with a separate input for every group would have to change every day. An array stores several values in order. Picture a row of numbered lockers. A slice tells us where to begin and how many lockers to visit. The function can read the row without making another copy.

Start with `[_]u16{ 2, 4, 3 }`. The underscore asks Zig to count the entries for us. The ampersand in `&groups` points to the original row. In `[]const u16` the brackets leave the length open and const prevents edits through this view. Follow `|n|` as a temporary name for the current entry. On each visit `sum += n` means `sum = sum + n`. Write the changing total on paper before looking at the output.

The array owns three numbers. Passing its address to a slice parameter gives the function a view with a length. The loop visits each count. Only the running sum needs to change.

## Trace the example

Follow sum through 0, 2, 6 and 9. A slice borrows storage, so this calculation needs neither a copy of the array nor an allocation. A u16 total is safe for these small groups. For a full event with many groups, choose a larger total or check for overflow first.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

fn total(groups: []const u16) u16 {
    var sum: u16 = 0;
    for (groups) |n| sum += n;
    return sum;
}

pub fn main() void {
    const groups = [_]u16{ 2, 4, 3 };
    std.debug.print("{d}\n", .{total(&groups)});
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
9
```

## Read the syntax

The underscore in `[_]u16` tells Zig to count the initializer elements and infer an array length. Contrast that with `[]const u16`, a slice carrying a pointer and a length. The function can read elements through this slice but cannot write through it. `&groups` takes the address of the array, which can become the slice expected by total.

The bars in `for (groups) |n|` give the current element a temporary name. Each iteration copies one integer into n. `sum += n` updates the running total. Passing a view avoids allocating another array, but the original storage must stay alive while the view is used.

## Try a change

Replace the groups with an empty array of the same element type.

<details>
<summary>Compare your result</summary>

Use [_]u16{} to get 0. The loop has no entries, so the accumulator keeps its initial value.

</details>
