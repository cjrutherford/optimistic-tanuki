# Calculate a line total

Keep prices in whole cents for this small example. A single expression after = supplies the function result. Braces around the call let a string template evaluate an expression.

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

## Try a change

Call subtotal with zero items, then with two items at 99 cents.

<details>
<summary>Compare your result</summary>

The results are 0 and 198 cents. Keep the dollar sign and braces around the entire expression.

</details>
