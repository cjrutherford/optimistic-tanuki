# Function Declarations

Functions are declared using the `func` keyword with a specific syntax in Go.

---

## Basic Syntax

```go
func functionName(parameterName parameterType) returnType {
    // function body
    return value
}
```

---

## Examples

### No Parameters, No Return

```go
func greet() {
    fmt.Println("Hello!")
}
```

### Single Parameter

```go
func greet(name string) {
    fmt.Println("Hello,", name)
}
```

### Multiple Parameters

```go
func add(a int, b int) int {
    return a + b
}

// Can simplify same type:
func add(a, b int) int {
    return a + b
}
```

### Multiple Parameters and Returns

```go
func divide(a, b float64) (float64, error) {
    if b == 0 {
        return 0, errors.New("division by zero")
    }
    return a / b, nil
}
```

---

## Parameter Naming

Parameters must have names (unlike return types which can be unnamed):

```go
// Valid
func foo(x int) int { return x }

// Invalid
func foo(int) int { return 0 }  // ERROR
```

---

## Best Practices

1. Use descriptive parameter names
2. Group same-type parameters together
3. Keep functions small and focused
4. Use multiple returns for error handling

---

## Challenge

Write a function that takes a first name and last name, and returns a full name with proper formatting.

## Practice · Make failure observable

A ratio function has to handle a zero denominator. Choose return values that distinguish failure from a legitimate result of zero. Trace 0 divided by 5 and 5 divided by 0.

<details>
<summary>Walk through the result</summary>

Return a number and an error. The first pair is zero and nil. The second is zero and a non-nil error. Test the error before using the number. Checking the number alone confuses these two inputs.

</details>

## Check your understanding

Declare a Go function called fullName that accepts two strings and returns one. What should fullName("Ada", "Lovelace") produce?

<details>
<summary>Compare your answer</summary>

func fullName(first, last string) string { return first + " " + last } produces "Ada Lovelace". The return type goes after the parameter list.

</details>
