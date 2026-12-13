# Test a rejected reservation

A rejection has two obligations. Report the error and preserve capacity. An assertion about the error alone would miss a method that subtracts before checking. Zig test blocks run with the test command. An otherwise successful test that changes the wrong state should fail.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `main.zig`. Let’s Go grades the quiz below. Your program runs locally.

```zig
const std = @import("std");

fn book(left: *u16, n: u16) !void {
    if (n > left.*) return error.Full;
    left.* -= n;
}

test "reject then fill" {
    var left: u16 = 4;
    try std.testing.expectError(error.Full, book(&left, 5));
    try std.testing.expectEqual(@as(u16, 4), left);
    try book(&left, 4);
    try std.testing.expectEqual(@as(u16, 0), left);
}
```

Run `zig test main.zig` from the project folder.

### Expected output

```text
All 1 tests passed.
```

## Read the syntax

In a type, `*u16` says the argument is a pointer. In an expression, `left.*` accesses the integer at that address. The spelling puts the dereference after the name. By contrast, `&left` in the test takes the address of the test variable.

A `test` block is discovered by the test command. `!void` means success carries no useful value but an error can travel back. `try` returns early on error. Here it propagates an assertion failure to the test runner. `@as(u16, 4)` supplies the intended type of the expected number.

## Try a change

Change > to >= in the guard. Identify the first failing operation and then restore the comparison.

<details>
<summary>Compare your result</summary>

The oversized booking still fails as expected. The exact fit unexpectedly returns Full at try book(&left, 4). The failure pinpoints an off-by-one condition.

</details>
