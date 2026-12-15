# Handle a missing quantity

Input may contain text. toIntOrNull returns an Int? so failure is visible to the caller. The Elvis operator ?: supplies a fallback only for null.

## Trace the example

Trace the expression in two steps. Parsing "none" yields null, so the right side of ?: supplies one. Parsing "0" gives an actual integer, so the fallback is skipped. The default is a business rule. A checkout that must reject unknown quantities needs a different rule.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

```kotlin
fun quantity(text: String): Int =
    text.toIntOrNull() ?: 1

fun main() {
    println(quantity("none"))
    println(quantity("0"))
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
1
0
```

## Read the syntax

The question mark in `Int?` expands the choices to an integer or null. The function toIntOrNull advertises that possibility in its result. A non-null Int cannot receive the missing value directly.

Read `text.toIntOrNull() ?: 1` as parse the text, then use the right side only if parsing gave null. The entire expression has type Int because both remaining paths supply a number. The related operator `?.` calls a member only if its receiver is present.

## Try a change

Try a negative quantity. Decide whether this policy should accept it.

<details>
<summary>Compare your result</summary>

The string "-2" parses successfully. Use text.toIntOrNull()?.takeIf { it >= 0 } ?: 1 to reject negatives while preserving zero.

</details>
