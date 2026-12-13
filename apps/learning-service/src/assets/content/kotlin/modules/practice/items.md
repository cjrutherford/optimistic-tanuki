# Group fields with a data class

A data class keeps the name, price and count together. Each list element is an Item. Inside the filter predicate, it refers to the current item.

## Run on your computer

Use the setup from the first lesson. Replace the entire example file for this exercise.

Save this as `Main.kt`. Let’s Go grades the quiz below. Your program runs locally.

```kotlin
data class Item(val name: String, val cents: Int, val count: Int)

fun main() {
    val items = listOf(Item("tea", 125, 3), Item("jam", 200, 0))
    val selected = items.filter { it.count > 0 }
    println(selected.map { it.name })
}
```

Run `kotlinc Main.kt -include-runtime -d lesson.jar && java -jar lesson.jar` from the project folder.

### Expected output

```text
[tea]
```

## Try a change

Add two jars of jam by changing the last argument of the second Item.

<details>
<summary>Compare your result</summary>

The names become [tea, jam]. The filter returns a new list, so printing items instead would include unselected entries too.

</details>
