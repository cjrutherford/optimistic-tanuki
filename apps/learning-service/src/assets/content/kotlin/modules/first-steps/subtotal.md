# Calculate a line total

Keep prices in whole cents for this small example. A single expression after = supplies the function result. Braces around the call let a string template evaluate an expression.

## Trace the example

A subtotal of 375 means three lots of 125. No division or rounding is needed. This example assumes small quantities. When accepting arbitrary input, decide how to reject negative counts and how to handle products that exceed the integer range.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

```kotlin
fun subtotal(cents: Int, count: Int): Int =
    cents * count

fun main() {
    println("${subtotal(125, 3)} cents")
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
375 cents
```

## Read the syntax

In `fun subtotal(cents: Int, count: Int): Int`, parameter names come before their types. The type after the closing parenthesis describes the result. The equals sign starts an expression body. Kotlin returns that expression’s value without a return statement.

Inside a string, a dollar sign followed by a simple name is sufficient for one value. The form `${subtotal(125, 3)}` uses braces because a function call is an expression with its own arguments. Kotlin evaluates it before inserting the result into the surrounding text.

## Try a change

Call subtotal with zero items, then with two items at 99 cents.

<details>
<summary>Compare your result</summary>

The results are 0 and 198 cents. Keep the dollar sign and braces around the entire expression.

</details>
