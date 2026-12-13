# Give the calculation a contract

Move subtraction into a function. Each argument has a type, and the type after the closing parenthesis describes the returned value. For this version, take care to pass at most as many reservations as seats.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

fn free(seats: u16, taken: u16) u16 {
    return seats - taken;
}

pub fn main() void {
    std.debug.print("{d}\n", .{free(20, 8)});
}
```

Run `zig run main.zig` from the project folder.

### Expected output

```text
12
```

## Try a change

Call free with 9 seats and 2 reservations. Predict the result before running.

<details>
<summary>Compare your result</summary>

You get 7. Reversing the arguments would put the result below zero, outside u16. The fourth lesson handles this case.

</details>
