# Combine repeated basket lines

The same item can appear several times. groupBy builds a map with one entry per key. The value for each key is a list, so sumOf still needs to visit each line. Sorting the keys makes the printed result independent of entry order.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

```kotlin
data class Line(val name: String, val count: Int)

fun main() {
    val lines = listOf(Line("tea", 2), Line("jam", 1), Line("tea", 4))
    val grouped = lines.groupBy { it.name }
    for ((name, entries) in grouped.toSortedMap()) {
        println("$name ${entries.sumOf { it.count }}")
    }
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
jam 1
tea 6
```

## Read the syntax

The expression `groupBy { it.name }` supplies a key for each line and produces a map from names to lists of lines. The loop header `for ((name, entries) in ...)` uses the outer parentheses for the loop and the inner ones to unpack each map entry into two local names.

Inside the template expression the lambda passed to sumOf gets one line at a time. Its it refers to that line, whereas entries refers to the entire group. Try naming the parameter line explicitly to make the two scopes clear.

## Try a change

Change one tea label to Tea. Then normalize labels in the grouping expression.

<details>
<summary>Compare your result</summary>

The mixed spelling produces two keys. Grouping by it.name.lowercase() merges them. Decide whether case is meaningful before normalizing a real identifier.

</details>
