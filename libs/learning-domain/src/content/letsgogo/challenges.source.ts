export interface CodeChallenge {
  id: string;
  lessonSlug: string;
  title: string;
  description: string;
  starterCode: string;
  testCode?: string;
  executionMode?: 'run' | 'test' | 'benchmark';
  expectedOutput?: string;
  validationPattern?: string;
  hints: string[];
  points: number;
  difficulty: 'easy' | 'medium' | 'hard';
}

export const challenges: CodeChallenge[] = [
  // TypeScript to Go Module
  {
    id: 'tsg-01',
    lessonSlug: 'type-system-comparison',
    title: 'Define Your First Struct',
    description:
      'Create a `User` struct with fields `ID` (int), `Name` (string), and `Email` (string). Return a User with ID=1, Name="Alice", Email="alice@example.com"',
    starterCode: `package main

import "fmt"

type User struct {
    // Define the User struct fields here
}

func main() {
    // Create and print a User
}`,
    expectedOutput: '{1 Alice alice@example.com}',
    testCode: `package main

import "testing"

func TestDefineUserStruct(t *testing.T) {
	u := User{ID: 1, Name: "Alice", Email: "alice@example.com"}
	if u.ID != 1 || u.Name != "Alice" || u.Email != "alice@example.com" {
		t.Errorf("input (ID: 1, Name: Alice, Email: alice@example.com): struct fields do not match required types or values")
	}
}`,
    executionMode: 'test',
    hints: [
      'Use `type User struct { }` to define a struct',
      'Fields are defined as `FieldName FieldType`',
      'Create with `User{Field: value, ...}`',
    ],
    points: 10,
    difficulty: 'easy',
  },
  {
    id: 'tsg-02',
    lessonSlug: 'type-system-comparison',
    title: 'Declare vs Assign',
    description:
      'Demonstrate the difference between := (short declaration) and = (assignment). Create a variable x with value 5 using :=, then change it to 10 using =. Print both values.',
    starterCode: `package main

import "fmt"

func main() {
    // Use := to declare and initialize x with 5
    
    fmt.Println("First value:", x)
    
    // Use = to assign x to 10
    
    fmt.Println("Second value:", x)
}`,
    expectedOutput: 'First value: 5\nSecond value: 10',
    hints: [
      'Use `x := 5` for short declaration (creates new variable)',
      'Use `x = 10` for assignment (changes existing variable)',
      'The difference: := declares, = assigns',
    ],
    points: 15,
    difficulty: 'medium',
  },
  {
    id: 'tsg-03',
    lessonSlug: 'type-system-comparison',
    title: 'Type Conversion',
    description:
      'Create a new type Age based on int. Create a variable of type Age with value 25. Then convert it to regular int and print the int value.',
    starterCode: `package main

import "fmt"

// Define Age as a new type based on int

type Age 

func main() {
    // Create a variable of type Age with value 25
    
    // Convert Age to int and print it
    
}`,
    expectedOutput: '25',
    validationPattern: '^25$',
    testCode: `package main

import "testing"

func TestAgeTypeConversion(t *testing.T) {
	var a Age = 25
	var i int = int(a)
	if i != 25 {
		t.Errorf("input (Age(25)): expected int(a) to evaluate to 25, got %d", i)
	}
}`,
    executionMode: 'test',
    hints: [
      'Define: `type Age int` creates a new type',
      'Create: `var myAge Age = 25`',
      'Convert: `int(myAge)` converts Age to int',
    ],
    points: 20,
    difficulty: 'medium',
  },
  {
    id: 'tsg-04',
    lessonSlug: 'type-system-comparison',
    title: 'Zero Values',
    description:
      'Declare variables of types int, string, bool, and *int without initializing them. Print their values to see Go zero values in action.',
    starterCode: `package main

import "fmt"

func main() {
    var i int
    var s string
    var b bool
    var p *int
    
    // Print all four variables
    
}`,
    expectedOutput: '0  false <nil>',
    hints: [
      'Use fmt.Println(i, s, b, p) to print all',
      'Zero values: int=0, string="", bool=false, pointer=nil',
      'Compare to JavaScript undefined/null behavior',
    ],
    points: 10,
    difficulty: 'easy',
  },
  {
    id: 'tsg-05',
    lessonSlug: 'error-handling',
    title: 'Handle Errors Properly',
    description:
      'Create a `divide` function that takes two floats and returns (float64, error). Return an error if divisor is 0. In main, call divide(10, 0) and handle the error.',
    starterCode: `package main

import "fmt"

var ErrDivideByZero = // define error here

func divide(a, b float64) (float64, error) {
    // Implement division with error handling
}

func main() {
    result, err := divide(10, 0)
    if err != nil {
        fmt.Println("Error:", err)
        return
    }
    fmt.Println("Result:", result)
}`,
    expectedOutput: 'Error: division by zero',
    testCode: `package main

import "testing"

func TestDivideZero(t *testing.T) {
	_, err := divide(10, 0)
	if err == nil {
		t.Errorf("input (10, 0): expected error for division by zero, got nil")
	}
}

func TestDivideValid(t *testing.T) {
	res, err := divide(10, 2)
	if err != nil || res != 5 {
		t.Errorf("input (10, 2): expected (5.0, nil), got (%.2f, %v)", res, err)
	}
}`,
    executionMode: 'test',
    hints: [
      'Use `errors.New("message")` to create errors',
      'Return `0, ErrDivideByZero` when divisor is 0',
      'Return `a/b, nil` when successful',
    ],
    points: 15,
    difficulty: 'medium',
  },

  // Quirks Module
  {
    id: 'q-01',
    lessonSlug: 'values-vs-pointers',
    title: 'Pointer Basics',
    description:
      'Create a `Person` struct with Name (string) and Age (int). Add a `Birthday()` method with a pointer receiver that increments Age. Call Birthday() on a Person and print the age.',
    starterCode: `package main

import "fmt"

type Person struct {
    Name string
    Age  int
}

// Add Birthday method with pointer receiver

func main() {
    p := Person{Name: "Alice", Age: 30}
    // Call Birthday() and print age
}`,
    expectedOutput: '31',
    testCode: `package main

import "testing"

func TestBirthdayPointerReceiver(t *testing.T) {
	p := Person{Name: "Alice", Age: 30}
	p.Birthday()
	if p.Age != 31 {
		t.Errorf("input (Person{Age: 30}): expected age 31 after Birthday(), got %d (ensure pointer receiver *Person is used)", p.Age)
	}
}`,
    executionMode: 'test',
    hints: [
      'Use `(p *Person) Birthday()` for pointer receiver',
      'Call with `p.Birthday()` - Go auto-dereferences',
      'Access field with `p.Age++` inside method',
    ],
    points: 15,
    difficulty: 'medium',
  },
  {
    id: 'q-02',
    lessonSlug: 'slices-arrays-maps',
    title: 'Slice Operations',
    description:
      'Create a slice with make that has length 0 and capacity 5. Append numbers 1, 2, 3 to it. Print the slice, its length, and capacity.',
    starterCode: `package main

import "fmt"

func main() {
    // Create slice with make
    // Append 1, 2, 3
    // Print: slice, len, cap
}`,
    expectedOutput: '[1 2 3] 3 5',
    hints: [
      'Use `make([]int, 0, 5)` for pre-allocated slice',
      'Use `append(slice, value)` to add elements',
      'Print with `fmt.Println(slice, len(slice), cap(slice))`',
    ],
    points: 10,
    difficulty: 'easy',
  },
  {
    id: 'q-03',
    lessonSlug: 'defer-panic-recover',
    title: 'Defer Magic',
    description:
      'Create a function that prints "First", then "Second", then "Third" using defer. Print each on its own line.',
    starterCode: `package main

import "fmt"

func main() {
    defer fmt.Println("Third")
    // Add two more defer statements
}`,
    expectedOutput: 'First\nSecond\nThird',
    hints: [
      'Use `defer` before statements to run at function end',
      'Deferred functions run in LIFO order (last in, first out)',
      'Order: First defer runs last',
    ],
    points: 10,
    difficulty: 'easy',
  },

  // Concurrency Module
  {
    id: 'c-01',
    lessonSlug: 'goroutines-101',
    title: 'Goroutine with WaitGroup',
    description:
      'Create a WaitGroup, add 3, launch 3 goroutines that each print "Done". Wait for all to complete, then print "All done!"',
    starterCode: `package main

import (
    "fmt"
    "sync"
)

func main() {
    var wg sync.WaitGroup
    
    // Launch 3 goroutines
    
    wg.Wait()
    fmt.Println("All done!")
}`,
    expectedOutput: 'Done\nDone\nDone\nAll done!',
    validationPattern: 'All done!',
    hints: [
      'Use `wg.Add(1)` before each goroutine',
      'Use `defer wg.Done()` inside goroutine',
      'wg.Wait() blocks until counter is 0',
    ],
    points: 15,
    difficulty: 'medium',
  },
  {
    id: 'c-02',
    lessonSlug: 'channels',
    title: 'Channel Communication',
    description:
      'Create an unbuffered channel. Launch a goroutine that sends "Hello from goroutine" to the channel. Receive and print the message.',
    starterCode: `package main

import "fmt"

func main() {
    ch := make(chan string)
    
    // Launch goroutine that sends to channel
    
    // Receive and print
}`,
    expectedOutput: 'Hello from goroutine',
    hints: [
      'Use `ch <- value` to send',
      'Use `<-ch` to receive',
      'Sender blocks until receiver is ready',
    ],
    points: 15,
    difficulty: 'medium',
  },
  {
    id: 'c-03',
    lessonSlug: 'select-statement',
    title: 'Select Two Channels',
    description:
      'Create two channels. Send to ch1 after 10ms, ch2 after 20ms. Use select to receive whichever comes first and print it.',
    starterCode: `package main

import (
    "fmt"
    "time"
)

func main() {
    ch1 := make(chan string)
    ch2 := make(chan string)
    
    go func() {
        time.Sleep(10 * time.Millisecond)
        ch1 <- "ch1"
    }()
    
    go func() {
        time.Sleep(20 * time.Millisecond)
        ch2 <- "ch2"
    }()
    
    // Use select to receive first message
}`,
    validationPattern: '^ch[12]$',
    hints: [
      'Use `select { case msg := <-ch1: ... case msg := <-ch2: ... }`',
      'Select picks the first ready case',
      'If both ready, Go chooses randomly',
    ],
    points: 25,
    difficulty: 'hard',
  },

  // Parallelism Module
  {
    id: 'p-01',
    lessonSlug: 'waitgroup-mutex',
    title: 'Safe Counter with Mutex',
    description:
      'Create a Counter with a Mutex and an int value. Add an Increment() method that increments the value with lock. Run 1000 goroutines incrementing the counter concurrently. Print final count.',
    starterCode: `package main

import (
    "fmt"
    "sync"
)

type Counter struct {
    // Add mutex and value
}

func (c *Counter) Increment() {
    // Lock, increment, unlock
}

func main() {
    var wg sync.WaitGroup
    counter := Counter{}
    
    for i := 0; i < 1000; i++ {
        wg.Add(1)
        go func() {
            defer wg.Done()
            counter.Increment()
        }()
    }
    
    wg.Wait()
    fmt.Println(counter.value)
}`,
    expectedOutput: '1000',
    testCode: `package main

import (
	"sync"
	"testing"
)

func TestConcurrentCounter(t *testing.T) {
	var wg sync.WaitGroup
	counter := Counter{}
	for i := 0; i < 100; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			counter.Increment()
		}()
	}
	wg.Wait()
	if counter.value != 100 {
		t.Errorf("input (100 concurrent increments): expected counter.value == 100, got %d (ensure mutex locks around increment)", counter.value)
	}
}`,
    executionMode: 'test',
    hints: [
      'Add `mu sync.Mutex` and `value int` to struct',
      'Use `c.mu.Lock()` and `defer c.mu.Unlock()`',
      'Increment with `c.value++` between lock/unlock',
    ],
    points: 20,
    difficulty: 'medium',
  },
  {
    id: 'p-02',
    lessonSlug: 'sync-atomic',
    title: 'Atomic Counter',
    description:
      'Use atomic.AddInt64 to increment a counter from 1000 goroutines. Start at 0, print final value.',
    starterCode: `package main

import (
    "fmt"
    "sync"
    "sync/atomic"
)

func main() {
    var counter int64
    var wg sync.WaitGroup
    
    for i := 0; i < 1000; i++ {
        wg.Add(1)
        go func() {
            defer wg.Done()
            // Use atomic.AddInt64
        }()
    }
    
    wg.Wait()
    fmt.Println(counter)
}`,
    expectedOutput: '1000',
    testCode: ``,
    executionMode: 'run',
    hints: [
      'Use `atomic.AddInt64(&counter, 1)` to add atomically',
      'Import "sync/atomic" package',
      'No mutex needed - atomic operations are lock-free',
    ],
    points: 15,
    difficulty: 'medium',
  },

  // Testing Module
  {
    id: 't-01',
    lessonSlug: 'testing-package',
    title: 'Write Your First Test',
    description:
      'Write a test for an Add function that adds two integers. Test that Add(2, 3) returns 5.',
    starterCode: `package main

import "testing"

// Implement Add function and its test

func TestAdd(t *testing.T) {
    result := Add(2, 3)
    if result != 5 {
        t.Errorf("Add(2, 3) = %d; want 5", result)
    }
}`,
    expectedOutput: 'PASS',
    executionMode: 'test',
    hints: [
      'Define `func Add(a, b int) int { return a + b }`',
      'Tests run with `go test`',
      'Use t.Errorf to report failures',
    ],
    points: 10,
    difficulty: 'easy',
  },
  {
    id: 't-02',
    lessonSlug: 'table-tests',
    title: 'Table-Driven Addition',
    description:
      'Complete the Add table with rows (1,2,3), (0,0,0), (-1,1,0), (10,20,30). Give each case a distinct name.',
    starterCode: `package main

import "testing"

func Add(a, b int) int {
    return a + b
}

func TestAddTable(t *testing.T) {
    tests := []struct {
        name string
        a, b int
        want int
    }{
        // Add test cases
    }
    
    if len(tests) != 4 { t.Fatal("Provide all four rows") }
    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            if Add(tt.a, tt.b) != tt.want { t.Error("wrong sum") }
        })
    }
}`,
    expectedOutput: 'PASS',
    executionMode: 'test',
    hints: [
      'Add test cases to the tests slice',
      'Use `tt.name`, `tt.a`, `tt.b`, `tt.want` in the test function',
      't.Run creates subtests',
    ],
    points: 15,
    difficulty: 'medium',
  },
  {
    id: 't-03',
    lessonSlug: 'benchmarks',
    title: 'Benchmark Addition',
    description:
      'Write a benchmark for Add that runs the operation. Use b.N for iteration.',
    starterCode: `package main

import "testing"

func Add(a, b int) int {
    return a + b
}

func BenchmarkAdd(b *testing.B) {
    for i := 0; i < b.N; i++ {
        // TODO: replace this line with a call to Add
        panic("missing benchmark operation")
    }
}`,
    expectedOutput: 'PASS',
    executionMode: 'benchmark',
    hints: [
      'Benchmark functions start with `Benchmark`',
      'Use `b.N` to get number of iterations',
      'Run with `go test -bench=.`',
    ],
    points: 30,
    difficulty: 'hard',
  },

  // GC Module
  {
    id: 'gc-01',
    lessonSlug: 'escape-analysis',
    title: 'Stack vs Heap',
    description:
      'Return a pointer to a local integer initialized to 42. Dereference it in main and print its value.',
    starterCode: `package main

import "fmt"

func newInt() *int {
    // TODO: return the address of a local integer set to 42
    return nil
}

func main() {
    p := newInt()
    fmt.Println(*p)
}`,
    expectedOutput: '42',
    testCode: `package main

import "testing"

func TestNewIntPointer(t *testing.T) {
	p := newInt()
	if p == nil {
		t.Fatalf("newInt(): expected non-nil pointer")
	}
	if *p != 42 {
		t.Errorf("newInt(): expected *p == 42, got %d", *p)
	}
}`,
    executionMode: 'test',
    hints: [
      'Returning `&localVariable` causes escape',
      'Go compiler decides stack vs heap automatically',
      'Run with `-gcflags="-m"` to see escape info',
    ],
    points: 20,
    difficulty: 'medium',
  },

  // Web Services Module
  {
    id: 'w-01',
    lessonSlug: 'net-http-basics',
    title: 'Simple HTTP Handler',
    description:
      'Create an HTTP server that responds to "/" with "Hello, World!" on port 8080. (Just print what would be served, validation is the handler)',
    starterCode: `package main

import (
    "fmt"
    "net/http"
)

func hello(w http.ResponseWriter, r *http.Request) {
    // Write "Hello, World!" to w
}

func main() {
    http.HandleFunc("/", hello)
    fmt.Println("Server would start on :8080")
    // Don't call ListenAndServe in playground
}`,
    expectedOutput: 'Server would start on :8080',
    testCode: `package main

import (
	"net/http/httptest"
	"testing"
)

func TestHelloHandler(t *testing.T) {
	req := httptest.NewRequest("GET", "/", nil)
	rec := httptest.NewRecorder()
	hello(rec, req)
	if rec.Body.String() != "Hello, World!" {
		t.Errorf("GET /: expected body 'Hello, World!', got %q", rec.Body.String())
	}
}`,
    executionMode: 'test',
    hints: [
      'Use `w.Write([]byte("Hello, World!"))`',
      'http.HandleFunc registers a handler',
      'Handler receives ResponseWriter and Request',
    ],
    points: 15,
    difficulty: 'medium',
  },

  // Stdlib Module
  {
    id: 's-01',
    lessonSlug: 'fmt-strings-strconv',
    title: 'String Manipulation',
    description:
      'Use strings.Contains to check if "Hello World" contains "World". Print "found" if true, "not found" if false.',
    starterCode: `package main

import (
    "fmt"
    "strings"
)

func main() {
    s := "Hello World"
    if /* TODO: use strings.Contains */ false {
        fmt.Println("found")
    } else {
        fmt.Println("not found")
    }
}`,
    expectedOutput: 'found',
    hints: [
      'Import "strings" package',
      'Use `strings.Contains(haystack, needle)`',
      'Returns true if substring exists',
    ],
    points: 10,
    difficulty: 'easy',
  },

  // Packages Module
  {
    id: 'pkg-01',
    lessonSlug: 'web-frameworks',
    title: 'Route a ping request',
    description:
      'Use http.NewServeMux to register GET /ping. Return status 200 and JSON {"message":"pong"}. Other paths must return 404.',
    starterCode: `package main

import "net/http"

func router() http.Handler {
    mux := http.NewServeMux()
    // TODO: register the route
    return mux
}`,
    expectedOutput: '',
    hints: [
      'Use mux.HandleFunc("GET /ping", handler) and write JSON to the response.',
    ],
    executionMode: 'test',
    testCode: `package main

import (
    "testing"
    "net/http/httptest"
    "encoding/json"
)

func TestBehavior(t *testing.T) {
    r := router()
    w := httptest.NewRecorder()
    r.ServeHTTP(w, httptest.NewRequest("GET", "/ping", nil))
    var data map[string]string
    if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &data) != nil || data["message"] != "pong" { t.Error("GET /ping should return a JSON pong") }
    w = httptest.NewRecorder()
    r.ServeHTTP(w, httptest.NewRequest("GET", "/other", nil))
    if w.Code != 404 { t.Error("Unexpected route") }
}`,
    validationPattern: '',
    points: 15,
    difficulty: 'medium',
  },

  // Polish Module
  {
    id: 'pol-01',
    lessonSlug: 'profiling',
    title: 'CPU Profile Setup',
    description:
      'Start CPU profiling to the provided file, check the error, defer stopping and print CPU profiling configured.',
    starterCode: `package main

import (
    "fmt"
    "os"
    "runtime/pprof"
)

func main() {
    f, err := os.Create("cpu.prof")
    if err != nil { panic(err) }
    defer f.Close()
    // TODO: start profiling to f, check the error and defer stopping
    fmt.Println("CPU profiling configured")
}`,
    expectedOutput: 'CPU profiling configured',
    hints: [
      'Use `pprof.StartCPUProfile(file)`',
      'Use `defer pprof.StopCPUProfile()` to stop',
      'View with: `go tool pprof cpu.prof`',
    ],
    points: 25,
    difficulty: 'hard',
  },

  // Additional Challenges for TypeScript to Go Module
  {
    id: 'tsg-06',
    lessonSlug: 'zero-values',
    title: 'Explore Zero Values',
    description:
      'Declare variables of type int, string, bool, float64, and []int without initialization. Print their zero values.',
    starterCode: `package main

import "fmt"

func main() {
    var (
        i int
        s string
        b bool
        f float64
        slice []int
    )
    
    // Print all zero values
}`,
    expectedOutput: '0  false 0 []',
    hints: [
      'Zero values: int=0, string="", bool=false, float64=0.0, slice=nil',
      'Use fmt.Println(i, s, b, f, slice)',
      'Compare to JavaScript undefined behavior',
    ],
    points: 10,
    difficulty: 'easy',
  },
  {
    id: 'tsg-07',
    lessonSlug: 'error-handling',
    title: 'Custom Error Types',
    description:
      'Implement checkPositive. Return the number and nil for nonnegative inputs. Otherwise return zero and a NegativeError containing the input. Its Is method should match ErrNegative.',
    starterCode: `package main

import "errors"
import "fmt"

var ErrNegative = errors.New("negative")

type NegativeError struct {
    Value int
}

func (e NegativeError) Error() string {
    return fmt.Sprintf("negative value: %d", e.Value)
}

func (e NegativeError) Is(target error) bool {
    return target == ErrNegative
}

func checkPositive(n int) (int, error) {
    // Return error if n < 0
}

func main() {
    _, err := checkPositive(-5)
    fmt.Println(err)
}`,
    expectedOutput: 'negative value: -5',
    testCode: `package main

import ("testing"; "errors")

func TestCheckPositiveSuccess(t *testing.T) {
	res, err := checkPositive(10)
	if err != nil || res != 10 {
		t.Errorf("input (10): expected (10, nil), got (%d, %v)", res, err)
	}
}

func TestCheckPositiveNegative(t *testing.T) {
	value, err := checkPositive(-5)
	if value != 0 || !errors.Is(err, ErrNegative) || err.Error() != "negative value: -5" {
		t.Error("Preserve the negative input and match ErrNegative")
	}
	if n, err := checkPositive(0); n != 0 || err != nil {
		t.Error("Zero is valid")
	}
}`,
    executionMode: 'test',
    hints: [
      'Implement the Error() method for custom errors',
      'Return (0, NegativeError{Value: n}) when negative',
      'Use errors.Is() to check error types',
    ],
    points: 20,
    difficulty: 'medium',
  },

  // Additional Challenges for GC Module
  {
    id: 'gc-02',
    lessonSlug: 'how-gc-works',
    title: 'GC Triggers',
    description:
      'Force garbage collection and release unused memory. Read runtime.MemStats and print Allocated: followed by a space, the byte count and " bytes".',
    starterCode: `package main

import (
    "fmt"
    "runtime"
    "runtime/debug"
)

func main() {
    // Allocate 1000 objects
    for i := 0; i < 1000; i++ {
        _ = make([]byte, 1000)
    }
    
    // Force GC
    // TODO: collect and release memory
    
    var m runtime.MemStats
    // TODO: read statistics into m
    
    fmt.Printf("Allocated: %d bytes\\n", m.Alloc)
}`,
    expectedOutput: '',
    validationPattern: '^Allocated: [1-9][0-9]* bytes$',
    hints: [
      'runtime.GC() triggers garbage collection',
      'runtime.ReadMemStats() reads memory statistics',
      'm.Alloc shows currently allocated bytes',
    ],
    points: 20,
    difficulty: 'medium',
  },
  {
    id: 'gc-03',
    lessonSlug: 'gc-friendly-code',
    title: 'Reduce Allocations',
    description:
      'Create a function that builds a string using + operator (bad), then rewrite to use strings.Builder (good). Print both results.',
    starterCode: `package main

import (
    "fmt"
    "strings"
)

func buildBad(words []string) string {
    s := ""
    for _, w := range words {
        s += w + " "
    }
    return s
}

func buildGood(words []string) string {
    // Use strings.Builder
    var b strings.Builder
    for _, w := range words {
        // TODO: append w and a space
    }
    return b.String()
}

func main() {
    words := []string{"Hello", "World", "From", "Go"}
    fmt.Println(buildBad(words))
    fmt.Println(buildGood(words))
}`,
    expectedOutput: 'Hello World From Go',
    validationPattern: 'Hello World From Go',
    testCode: `package main

import (
	"strings"
	"testing"
)

func TestBuildGoodBuilder(t *testing.T) {
	words := []string{"Hello", "World", "From", "Go"}
	got := strings.TrimSpace(buildGood(words))
	want := "Hello World From Go"
	if got != want {
		t.Errorf("input (%v): expected %q, got %q", words, want, got)
	}
}`,
    executionMode: 'test',
    hints: [
      'strings.Builder uses less memory than string concatenation',
      'Use b.WriteString() to add strings',
      'Use b.String() to get final string',
    ],
    points: 25,
    difficulty: 'medium',
  },

  // Additional Challenges for Concurrency
  {
    id: 'c-04',
    lessonSlug: 'goroutines-101',
    title: 'Goroutine Leak Prevention',
    description:
      'Start a worker waiting on done. After 1ms close done, wait for the worker to acknowledge cancellation, then print Timed out.',
    starterCode: `package main

import ("fmt"; "time")

func main() {
    done := make(chan struct{})
    stopped := make(chan struct{})
    go func() {
        // TODO: wait for done and close stopped
    }()
    time.Sleep(time.Millisecond)
    // TODO: signal cancellation and wait for stopped
    fmt.Println("Timed out")
}`,
    expectedOutput: 'Timed out',
    validationPattern: 'Timed out',
    hints: [
      'Use a done channel for cancellation',
      'select with <-time.After() for timeout',
      'Check done channel in worker',
    ],
    points: 20,
    difficulty: 'medium',
  },
  {
    id: 'c-05',
    lessonSlug: 'channels',
    title: 'Buffered Channel',
    description:
      'Create a buffered string channel with capacity 3. Send three values before receiving. Print "Sent all 3 values" when full.',
    starterCode: `package main

import "fmt"

func main() {
    // TODO: create a buffered channel named ch
    
    ch <- "first"
    ch <- "second"
    ch <- "third"
    
    // Check if channel is full
    if len(ch) == cap(ch) {
        fmt.Println("Sent all 3 values")
    }
}`,
    expectedOutput: 'Sent all 3 values',
    hints: [
      'make(chan T, capacity) creates buffered channel',
      'len(ch) = number of items in queue',
      'cap(ch) = total capacity',
    ],
    points: 15,
    difficulty: 'easy',
  },

  // Additional Challenges for Testing
  {
    id: 't-04',
    lessonSlug: 'testing-package',
    title: 'Test with Subtests',
    description:
      'Implement Multiply and use the supplied subtests to check positive, zero and negative products.',
    starterCode: `package main

import "testing"

func Multiply(a, b int) int {
    return 0 // TODO: implement multiplication
}

func TestMultiply(t *testing.T) {
    tests := []struct {
        name string
        a, b int
        want int
    }{
        {"positive", 2, 3, 6},
        {"zero", 0, 5, 0},
        {"negative", -1, 4, -4},
    }
    
    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            if got := Multiply(tt.a, tt.b); got != tt.want {
                t.Errorf("Multiply(%d, %d) = %d; want %d", tt.a, tt.b, got, tt.want)
            }
        })
    }
}`,
    expectedOutput: 'PASS',
    hints: [
      'Use t.Run() for subtests',
      'Each subtest gets a clean slate',
      'Use table-driven approach',
    ],
    executionMode: 'test',
    points: 15,
    difficulty: 'medium',
  },

  // Additional Challenges for Web Services
  {
    id: 'w-02',
    lessonSlug: 'rest-apis',
    title: 'JSON Response',
    description:
      'Implement create to send HTTP 201, Content-Type application/json and the JSON object {"created":true}.',
    starterCode: `package main

import "net/http"

func create(w http.ResponseWriter, r *http.Request) {
    // TODO: headers, status, then body
}`,
    expectedOutput: '',
    validationPattern: '',
    hints: [
      'Set the header before WriteHeader. Use json.NewEncoder(w).Encode to write the object.',
    ],
    executionMode: 'test',
    testCode: `package main

import (
    "testing"
    "net/http/httptest"
    "encoding/json"
    "strings"
)

func TestBehavior(t *testing.T) {
    w := httptest.NewRecorder()
    create(w, httptest.NewRequest("POST", "/", nil))
    var data map[string]bool
    if w.Code != 201 { t.Error("Write status 201 before writing the body") }
    if !strings.HasPrefix(w.Result().Header.Get("Content-Type"), "application/json") { t.Error("Set the JSON content type first") }
    if json.Unmarshal(w.Body.Bytes(), &data) != nil || !data["created"] { t.Error("Check the created flag") }
}`,
    points: 20,
    difficulty: 'medium',
  },
  {
    id: 'w-03',
    lessonSlug: 'middleware',
    title: 'Logging Middleware',
    description:
      'Log the method and path separated by one space using logLine before forwarding the request.',
    starterCode: `package main

import "net/http"

func middleware(next http.Handler, logLine func(string)) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        // TODO: apply the middleware
        next.ServeHTTP(w, r)
    })
}`,
    expectedOutput: '',
    validationPattern: '',
    hints: ['Combine r.Method and r.URL.Path.'],
    executionMode: 'test',
    testCode: `package main

import (
    "testing"
    "net/http"
    "net/http/httptest"
)

func TestBehavior(t *testing.T) {
    seen := ""; logLine := func(line string) { seen = line }
    called := 0
    next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        called++
        if seen != "POST /items" { t.Error("Log POST /items before calling next") }
    })
    middleware(next, logLine).ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("POST", "/items", nil))
    if called != 1 { t.Error("Forward exactly once") }
}`,
    points: 20,
    difficulty: 'medium',
  },

  // Additional Challenges for Stdlib
  {
    id: 's-02',
    lessonSlug: 'encoding-packages',
    title: 'JSON Marshal',
    description:
      'Add JSON tags to User so Name, Age and Active serialize as name, age and active. Marshal and print the example user.',
    starterCode: `package main

import (
    "encoding/json"
    "fmt"
)

type User struct {
    Name   string
    Age    int
    Active bool
}

func main() {
    u := User{Name: "Alice", Age: 30, Active: true}

    data, _ := json.Marshal(u)
    fmt.Println(string(data))
}`,
    expectedOutput: '{"name":"Alice","age":30,"active":true}',
    testCode: `package main

import (
	"encoding/json"
	"testing"
)

func TestUserJSON(t *testing.T) {
	u := User{Name: "Alice", Age: 30, Active: true}
	data, err := json.Marshal(u)
	if err != nil {
		t.Fatalf("json.Marshal failed: %v", err)
	}
	var m map[string]any
	if err := json.Unmarshal(data, &m); err != nil {
		t.Fatalf("json.Unmarshal failed: %v", err)
	}
	if m["name"] != "Alice" || m["age"] != float64(30) || m["active"] != true {
		t.Errorf("input (User{Name: 'Alice', Age: 30, Active: true}): expected json tags name, age, active, got %s", string(data))
	}
}`,
    executionMode: 'test',
    hints: [
      'Use json.Marshal() to convert to JSON',
      'Use field tags: json:"fieldname"',
      'Use string(data) to convert []byte to string',
    ],
    points: 15,
    difficulty: 'easy',
  },
  {
    id: 's-03',
    lessonSlug: 'net-http-context',
    title: 'Context Timeout',
    description:
      'Apply a 100ms timeout to the request context, pass the updated request to next, and cancel the context on return.',
    starterCode: `package main

import "net/http"

func middleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        // TODO: apply the middleware
        next.ServeHTTP(w, r)
    })
}`,
    expectedOutput: '',
    validationPattern: '',
    hints: ['Use context.WithTimeout, defer cancel(), and r.WithContext(ctx).'],
    executionMode: 'test',
    testCode: `package main

import (
    "testing"
    "net/http"
    "net/http/httptest"
    "time"
)

func TestBehavior(t *testing.T) {
    var done <-chan struct{}
    called := 0
    next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        called++
        deadline, ok := r.Context().Deadline(); done = r.Context().Done(); if !ok || time.Until(deadline) <= 0 || time.Until(deadline) > 100*time.Millisecond { t.Error("Expected a deadline within 100ms") }
    })
    middleware(next).ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("POST", "/items", nil))
    if called != 1 { t.Error("Forward exactly once") }
    select { case <-done: default: t.Error("Cancel the context on return") }
}`,
    points: 25,
    difficulty: 'hard',
  },

  // Additional Challenges for Packages
  {
    id: 'pkg-02',
    lessonSlug: 'orms-db',
    title: 'Bind a SQL parameter',
    description:
      'Return the query SELECT name FROM users WHERE id = ? and the separate integer argument. Keep the placeholder so a driver can bind the ID. No database is needed.',
    starterCode: `package main

func lookup(id int) (string, int) {
    return "", 0
}`,
    expectedOutput: '',
    validationPattern: '',
    hints: ['Return two values separated by a comma.'],
    executionMode: 'test',
    testCode: `package main

import (
    "testing"
    "strings"
)

func TestBehavior(t *testing.T) {
    for _, id := range []int{1, 42} {
        query, arg := lookup(id)
        if strings.ToLower(strings.Join(strings.Fields(query), " ")) != "select name from users where id = ?" || arg != id { t.Error("Keep the question mark and return the ID separately") }
    }
}`,
    points: 15,
    difficulty: 'medium',
  },
  {
    id: 'pkg-03',
    lessonSlug: 'utilities',
    title: 'Configuration defaults',
    description:
      'Return the supplied port string, or "8080" if it is empty. This is the fallback step after reading an environment variable.',
    starterCode: `package main

func port(value string) string {
    return ""
}`,
    expectedOutput: '',
    hints: ['Try the example first. Then check the boundary case.'],
    executionMode: 'test',
    testCode: `package main

import (
    "testing"

)

func TestBehavior(t *testing.T) {
    if port("") != "8080" || port("9090") != "9090" { t.Error("Check the default and the override") }
}`,
    validationPattern: '',
    points: 15,
    difficulty: 'easy',
  },

  // Additional Challenges for Polish
  {
    id: 'pol-02',
    lessonSlug: 'security',
    title: 'Secure Headers',
    description:
      'Set X-Content-Type-Options to nosniff and X-Frame-Options to DENY before calling next.',
    starterCode: `package main

import "net/http"

func middleware(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        // TODO: apply the middleware
        next.ServeHTTP(w, r)
    })
}`,
    expectedOutput: '',
    validationPattern: '',
    hints: ['Use w.Header().Set for each header.'],
    executionMode: 'test',
    testCode: `package main

import (
    "testing"
    "net/http"
    "net/http/httptest"
)

func TestBehavior(t *testing.T) {
    
    called := 0
    next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        called++
        if w.Header().Get("X-Content-Type-Options") != "nosniff" || w.Header().Get("X-Frame-Options") != "DENY" { t.Error("Set both headers before calling next") }
    })
    middleware(next).ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("POST", "/items", nil))
    if called != 1 { t.Error("Forward exactly once") }
}`,
    points: 20,
    difficulty: 'medium',
  },
  {
    id: 'pol-03',
    lessonSlug: 'deployment',
    title: 'Copy the built binary',
    description:
      'Return the Dockerfile COPY instruction to copy /app/main from the builder stage to /main in the final stage.',
    starterCode: `package main

func copyInstruction() string {
    return ""
}`,
    expectedOutput: '',
    hints: ['Use COPY --from=stage source destination.'],
    executionMode: 'test',
    testCode: `package main

import (
    "testing"
    "strings"
)

func TestBehavior(t *testing.T) {
    if strings.Join(strings.Fields(copyInstruction()), " ") != "COPY --from=builder /app/main /main" { t.Error("Check the stage, source path and destination") }
}`,
    validationPattern: '',
    points: 15,
    difficulty: 'medium',
  },

  // Basics Module - Hello World
  {
    id: 'b-01',
    lessonSlug: 'hello-world',
    title: 'Your First Go Program',
    description:
      'Write a Go program that prints "Hello, World!" to the console.',
    starterCode: `package main

import "fmt"

func main() {
    // Print "Hello, World!" to the console
    
}`,
    expectedOutput: 'Hello, World!',
    hints: [
      'Use fmt.Println() to print to console',
      'Make sure to include the newline character or use Println',
    ],
    points: 10,
    difficulty: 'easy',
  },
  {
    id: 'b-02',
    lessonSlug: 'hello-world',
    title: 'Multiple Print Statements',
    description: 'Print Alice and Go on separate lines.',
    starterCode: `package main

import "fmt"

func main() {
    // TODO: print Alice, then Go
}`,
    expectedOutput: 'Alice\nGo',
    hints: [
      'Use fmt.Println() for each line',
      'Strings need to be in double quotes',
    ],
    points: 10,
    difficulty: 'easy',
  },

  // Basics Module - Variables & Types
  {
    id: 'b-03',
    lessonSlug: 'variables-types',
    title: 'Declare Variables',
    description:
      'Declare Alice (string), 25 (int) and true (bool). Print all three on one line separated by spaces.',
    starterCode: `package main

import "fmt"

func main() {
    // Declare name (string), age (int), and isStudent (bool)
    
    // Print all three variables
    
}`,
    expectedOutput: 'Alice 25 true',
    hints: [
      'Use var name string = "Alice"',
      'Use var age int = 25',
      'Use var isStudent bool = true',
    ],
    points: 15,
    difficulty: 'easy',
  },
  {
    id: 'b-04',
    lessonSlug: 'variables-types',
    title: 'Short Variable Declaration',
    description:
      'Use := to declare name, age and balance as Bob, 30 and 99.99. Print them on one line.',
    starterCode: `package main

import "fmt"

func main() {
    // Use := to create name, age, and balance
    
    fmt.Println(name, age, balance)
}`,
    expectedOutput: 'Bob 30 99.99',
    hints: ['Use name := "Bob"', 'Use age := 30', 'Use balance := 99.99'],
    points: 15,
    difficulty: 'easy',
  },
  {
    id: 'b-05',
    lessonSlug: 'variables-types',
    title: 'Type Conversion',
    description:
      'Convert an int to a string and concatenate it with another string.',
    starterCode: `package main

import "fmt"

func main() {
    age := 25
    // Use Sprintf to create "I am 25 years old"
    // TODO: assign the formatted sentence to result
    fmt.Println(result)
}`,
    expectedOutput: 'I am 25 years old',
    hints: [
      'Use fmt.Sprintf() for formatting',
      'Use %d format specifier for integers',
    ],
    points: 20,
    difficulty: 'medium',
  },

  // Basics Module - Functions
  {
    id: 'b-06',
    lessonSlug: 'functions',
    title: 'Basic Function',
    description:
      'Write a function called greet that takes a string parameter and returns a greeting.',
    starterCode: `package main

import "fmt"

func greet(name string) string {
    // Return "Hello, [name]!"
    
}

func main() {
    result := greet("World")
    fmt.Println(result)
}`,
    expectedOutput: 'Hello, World!',
    hints: [
      'Use return "Hello, " + name + "!"',
      'In Go, string concatenation uses +',
    ],
    points: 15,
    difficulty: 'easy',
  },
  {
    id: 'b-07',
    lessonSlug: 'functions',
    title: 'Multiple Return Values',
    description:
      'Write a function that divides two numbers and returns both the result and any error.',
    starterCode: `package main

import "fmt"

func divide(a, b float64) (float64, error) {
    // Return a/b and nil for error
    
}

func main() {
    result, err := divide(10, 2)
    if err != nil {
        fmt.Println("Error:", err)
        return
    }
    fmt.Printf("Result: %.2f", result)
}`,
    expectedOutput: 'Result: 5.00',
    testCode: `package main

import "testing"

func TestDivide(t *testing.T) {
	res, err := divide(10, 2)
	if err != nil || res != 5 {
		t.Errorf("input (10, 2): expected (5.0, nil), got (%.2f, %v)", res, err)
	}
}`,
    executionMode: 'test',
    hints: [
      'Return multiple values with (result, error)',
      'Return a/b, nil when division succeeds',
    ],
    points: 20,
    difficulty: 'medium',
  },

  // Basics Module - Control Flow
  {
    id: 'b-08',
    lessonSlug: 'control-flow',
    title: 'If-Else Statement',
    description:
      'Write a function that checks if a number is positive, negative, or zero.',
    starterCode: `package main

import "fmt"

func checkNumber(n int) string {
    // Return "positive", "negative", or "zero"
    
}

func main() {
    fmt.Println(checkNumber(5))
    fmt.Println(checkNumber(-3))
    fmt.Println(checkNumber(0))
}`,
    expectedOutput: 'positive\nnegative\nzero',
    testCode: `package main

import "testing"

func TestCheckNumberPositive(t *testing.T) {
	if got := checkNumber(5); got != "positive" {
		t.Errorf("input (5): expected 'positive', got %q", got)
	}
}

func TestCheckNumberNegative(t *testing.T) {
	if got := checkNumber(-3); got != "negative" {
		t.Errorf("input (-3): expected 'negative', got %q", got)
	}
}

func TestCheckNumberZero(t *testing.T) {
	if got := checkNumber(0); got != "zero" {
		t.Errorf("input (0): expected 'zero', got %q", got)
	}
}`,
    executionMode: 'test',
    hints: [
      'Use if n > 0 { return "positive" }',
      'Use else if n < 0 { return "negative" }',
      'Use else { return "zero" }',
    ],
    points: 15,
    difficulty: 'easy',
  },

  // Sub-lesson Challenges - Basic Types
  {
    id: 'b-09',
    lessonSlug: 'basic-types',
    title: 'Integer Types',
    description:
      'Declare num8 (int8) as 100, num16 (int16) as 1000 and num (int) as 100000. Print them in that order.',
    starterCode: `package main

import "fmt"

func main() {
    // TODO: declare num8, num16 and num
    
    fmt.Printf("%d %d %d", num8, num16, num)
}`,
    expectedOutput: '100 1000 100000',
    hints: [
      'int8 can store -128 to 127',
      'int16 can store -32768 to 32767',
      'int is platform dependent',
    ],
    points: 10,
    difficulty: 'easy',
  },
  {
    id: 'b-10',
    lessonSlug: 'basic-types',
    title: 'Float Precision',
    description:
      'Demonstrate the difference between float32 and float64 precision.',
    starterCode: `package main

import "fmt"

func main() {
    pi64 := 3.14159265359
    pi32 := /* TODO: convert pi64 */ 0.0
    
    fmt.Printf("%.8f\\n", pi64)
    fmt.Printf("%.8f", pi32)
}`,
    expectedOutput: '3.14159265\n3.14159274',
    hints: [
      'float32 has ~7 significant digits of precision',
      'float64 has ~15 significant digits of precision',
      'Converting float64 to float32 loses precision',
    ],
    points: 15,
    difficulty: 'medium',
  },

  // Sub-lesson Challenges - Type Conversion
  {
    id: 'b-11',
    lessonSlug: 'type-conversion',
    title: 'String to Int',
    description: 'Convert the string "42" to an integer and add 8 to it.',
    starterCode: `package main

import (
    "fmt"
    "strconv"
)

func main() {
    s := "42"
    // Convert s to int and add 8
    
    fmt.Println(result)
}`,
    expectedOutput: '50',
    hints: [
      'Use strconv.Atoi() to convert string to int',
      'Handle the error if conversion fails',
    ],
    points: 15,
    difficulty: 'easy',
  },
  {
    id: 'b-12',
    lessonSlug: 'type-conversion',
    title: 'Int to String',
    description:
      'Convert the number 123 to a string and concatenate with "ABC".',
    starterCode: `package main

import (
    "fmt"
    "strconv"
)

func main() {
    num := 123
    // Convert num to string and concatenate with "ABC"
    
    fmt.Println(result)
}`,
    expectedOutput: 'ABC123',
    hints: [
      'Use strconv.Itoa() to convert int to string',
      'Use + for string concatenation',
    ],
    points: 15,
    difficulty: 'easy',
  },

  // Sub-lesson Challenges - Custom Types
  {
    id: 'b-13',
    lessonSlug: 'custom-types',
    title: 'Custom Type Methods',
    description:
      'Create a Counter type with an Increment method and print the result.',
    starterCode: `package main

import "fmt"

type Counter int

func (c Counter) Increment() Counter {
    // Increment c and return new value
    
}

func main() {
    var c Counter = 5
    c = c.Increment()
    fmt.Println(c)
}`,
    expectedOutput: '6',
    testCode: `package main

import "testing"

func TestCounterIncrement(t *testing.T) {
	var c Counter = 5
	c = c.Increment()
	if c != 6 {
		t.Errorf("input (Counter(5).Increment()): expected 6, got %d", c)
	}
}`,
    executionMode: 'test',
    hints: [
      'Define method with (c Counter) receiver',
      'Return c + 1 cast to Counter',
    ],
    points: 20,
    difficulty: 'medium',
  },

  // Sub-lesson Challenges - If/Else
  {
    id: 'b-14',
    lessonSlug: 'if-else',
    title: 'Even or Odd',
    description:
      'Write a function that returns "even" if a number is even, or "odd" if odd.',
    starterCode: `package main

import "fmt"

func isEven(n int) string {
    // Return "even" or "odd"
    
}

func main() {
    fmt.Println(isEven(4))
    fmt.Println(isEven(7))
}`,
    expectedOutput: 'even\nodd',
    testCode: `package main

import "testing"

func TestIsEven(t *testing.T) {
	if got := isEven(4); got != "even" {
		t.Errorf("input (4): expected 'even', got %q", got)
	}
	if got := isEven(7); got != "odd" {
		t.Errorf("input (7): expected 'odd', got %q", got)
	}
}`,
    executionMode: 'test',
    hints: ['Use n % 2 to check divisibility', 'If remainder is 0, it is even'],
    points: 10,
    difficulty: 'easy',
  },

  // Sub-lesson Challenges - Switch
  {
    id: 'b-15',
    lessonSlug: 'switch-statements',
    title: 'Day of Week',
    description:
      'Use a switch to return Monday through Sunday for 1 through 7. Return "Invalid" otherwise.',
    starterCode: `package main

import "fmt"

func dayName(n int) string {
    // Return "Monday" to "Sunday" for 1-7, "Invalid" otherwise
    
}

func main() {
    fmt.Println(dayName(1))
    fmt.Println(dayName(5))
    fmt.Println(dayName(8))
}`,
    expectedOutput: 'Monday\nFriday\nInvalid',
    testCode: `package main

import "testing"

func TestDayNameMonday(t *testing.T) {
	if got := dayName(1); got != "Monday" {
		t.Errorf("input (1): expected 'Monday', got %q", got)
	}
}

func TestDayNameFriday(t *testing.T) {
	if got := dayName(5); got != "Friday" {
		t.Errorf("input (5): expected 'Friday', got %q", got)
	}
}

func TestDayNameInvalid(t *testing.T) {
	if got := dayName(8); got != "Invalid" {
		t.Errorf("input (8): expected 'Invalid', got %q", got)
	}
}`,
    executionMode: 'test',
    hints: ['Use switch n { case 1: ... }', 'Use default for invalid numbers'],
    points: 15,
    difficulty: 'easy',
  },

  // Sub-lesson Challenges - Loops
  {
    id: 'b-16',
    lessonSlug: 'loops',
    title: 'Sum with Loop',
    description: 'Use a for loop to calculate the sum of numbers 1 to 10.',
    starterCode: `package main

import "fmt"

func main() {
    sum := 0
    // Add numbers 1 through 10 to sum
    
    fmt.Println(sum)
}`,
    expectedOutput: '55',
    hints: ['Use for i := 1; i <= 10; i++', 'Add each i to sum'],
    points: 10,
    difficulty: 'easy',
  },
  {
    id: 'b-17',
    lessonSlug: 'loops',
    title: 'Range Over Slice',
    description:
      'Use range to iterate over a slice and sum only the even numbers.',
    starterCode: `package main

import "fmt"

func main() {
    nums := []int{1, 2, 3, 4, 5, 6, 7, 8, 9, 10}
    sum := 0
    // Use range to add only even numbers
    
    fmt.Println(sum)
}`,
    expectedOutput: '30',
    hints: ['Use for i, v := range nums', 'Check if v % 2 == 0'],
    points: 15,
    difficulty: 'medium',
  },

  // Sub-lesson Challenges - Package Declaration
  {
    id: 'b-18',
    lessonSlug: 'package-declaration',
    title: 'Export an addition function',
    description:
      'In this executable package, define the exported function Add(a, b int) int. A separate utils package would expose it as utils.Add.',
    starterCode: `package main

// TODO: declare Add`,
    expectedOutput: '',
    hints: ['Try the example first. Then check the boundary case.'],
    executionMode: 'test',
    testCode: `package main

import (
    "testing"

)

func TestBehavior(t *testing.T) {
    if Add(2, 3) != 5 || Add(-1, 1) != 0 { t.Error("Return the sum of both arguments") }
}`,
    validationPattern: '',
    points: 10,
    difficulty: 'easy',
  },

  // Sub-lesson Challenges - Import Statements
  {
    id: 'b-19',
    lessonSlug: 'import-statements',
    title: 'Multiple Imports',
    description:
      'Import fmt and strings packages and use them to print an uppercase string.',
    starterCode: `package main

import (
    "fmt"
    "strings"
)

func main() {
    s := "hello world"
    // Use strings.ToUpper to make s uppercase
    
    fmt.Println(result)
}`,
    expectedOutput: 'HELLO WORLD',
    hints: ['Use strings.ToUpper(s)', 'Print the result'],
    points: 10,
    difficulty: 'easy',
  },

  // Sub-lesson Challenges - Init Functions
  {
    id: 'b-20',
    lessonSlug: 'init-functions',
    title: 'Init Setup',
    description:
      'Use an init function to set an initial value, then print it in main.',
    starterCode: `package main

import "fmt"

var value int

func init() {
    // Set value to 42 in init
    
}

func main() {
    fmt.Println(value)
}`,
    expectedOutput: '42',
    hints: [
      'init() runs before main()',
      'Assign to the package-level variable',
    ],
    points: 15,
    difficulty: 'medium',
  },

  // Additional Challenges for Other Modules
  // Error Handling Sub-lessons
  {
    id: 'tsg-08',
    lessonSlug: 'error-handling',
    title: 'Error Type',
    description:
      'Return a MyError from fail with the message "something went wrong".',
    starterCode: `package main

import "fmt"

type MyError struct {
    msg string
}

func (e MyError) Error() string {
    return e.msg
}

func fail() error {
    // Return a MyError
    
}

func main() {
    err := fail()
    fmt.Println(err)
}`,
    expectedOutput: 'something went wrong',
    testCode: `package main

import "testing"

func TestFailReturnsError(t *testing.T) {
	err := fail()
	if err == nil {
		t.Errorf("fail(): expected non-nil error")
	} else if err.Error() != "something went wrong" {
		t.Errorf("fail(): expected error message %q, got %q", "something went wrong", err.Error())
	}
}`,
    executionMode: 'test',
    hints: [
      'Return MyError{msg: "something went wrong"}',
      'Implement Error() string method',
    ],
    points: 20,
    difficulty: 'medium',
  },

  // Defer Sub-lessons
  {
    id: 'q-04',
    lessonSlug: 'defer-panic-recover',
    title: 'Defer Basics',
    description:
      'Use defer to print world after hello. Keep the call that prints world first in the source.',
    starterCode: `package main

import "fmt"

func main() {
    fmt.Println("world")
    fmt.Println("hello")
}`,
    expectedOutput: 'hello\nworld',
    hints: [
      'defer runs after the surrounding function returns',
      'defer executes in LIFO order',
    ],
    points: 10,
    difficulty: 'easy',
  },

  // Select Sub-lessons
  {
    id: 'c-06',
    lessonSlug: 'select-statement',
    title: 'Basic Select',
    description:
      'Use select twice to receive both messages, one per line in either order.',
    starterCode: `package main

import "fmt"

func main() {
    ch1 := make(chan string)
    ch2 := make(chan string)
    
    go func() { ch1 <- "from ch1" }()
    go func() { ch2 <- "from ch2" }()
    
    // TODO: receive and print both messages
}`,
    expectedOutput: '',
    hints: [
      'select blocks until one case is ready',
      'Cases are evaluated simultaneously',
    ],
    validationPattern: '^(from ch1\\nfrom ch2|from ch2\\nfrom ch1)$',
    points: 15,
    difficulty: 'medium',
  },

  // WaitGroup Sub-lessons
  {
    id: 'p-03',
    lessonSlug: 'waitgroup-mutex',
    title: 'WaitGroup Usage',
    description:
      'Wait for three goroutines. Print Goroutine 0, Goroutine 1 and Goroutine 2 once each in any order, then All done.',
    starterCode: `package main

import (
    "fmt"
    "sync"
)

func main() {
    var wg sync.WaitGroup
    
    for i := 0; i < 3; i++ {
        // TODO: register worker
        go func(n int) {
            // TODO: signal completion
            fmt.Println("Goroutine", n)
        }(i)
    }
    
    // TODO: wait here
    fmt.Println("All done")
}`,
    expectedOutput: '',
    hints: [
      'wg.Add(1) before each goroutine',
      'wg.Done() in each goroutine',
      'wg.Wait() blocks until counter is 0',
    ],
    validationPattern:
      '^Goroutine ([012])\\nGoroutine (?!\\1)([012])\\nGoroutine (?!\\1|\\2)[012]\\nAll done$',
    points: 15,
    difficulty: 'medium',
  },

  // Benchmark Sub-lessons
  {
    id: 't-05',
    lessonSlug: 'benchmarks',
    title: 'Benchmark Function',
    description:
      'Write BenchmarkHello using b.N iterations. Call hello() once per iteration.',
    starterCode: `package main

import "testing"

// TODO: write BenchmarkHello to call hello once per iteration of b.N
func hello() string { return "hello" }`,
    expectedOutput: 'PASS',
    hints: [
      'Benchmark functions start with Benchmark',
      'b.N is the number of iterations',
    ],
    executionMode: 'benchmark',
    points: 10,
    difficulty: 'easy',
  },

  // Middleware Sub-lessons
  {
    id: 'w-04',
    lessonSlug: 'middleware',
    title: 'Basic Middleware',
    description:
      'Log the HTTP method and URL path on one line before calling next. The provided request should print GET /hello and then Hello! on the next line.',
    starterCode: `package main

import ("fmt"; "net/http"; "net/http/httptest")

func loggingMiddleware(next http.HandlerFunc) http.HandlerFunc {
    return func(w http.ResponseWriter, r *http.Request) {
        // Log the request method and path
        // TODO: print the method and path separated by a space
        next(w, r)
    }
}

func main() {
    handler := loggingMiddleware(func(w http.ResponseWriter, r *http.Request) {
        fmt.Fprintln(w, "Hello!")
    })
    w := httptest.NewRecorder()
    handler(w, httptest.NewRequest("GET", "/hello", nil))
    fmt.Print(w.Body.String())
}`,
    expectedOutput: 'GET /hello\nHello!',
    hints: [
      'Middleware takes a HandlerFunc and returns a HandlerFunc',
      'Call next(w, r) to pass control to the next handler',
    ],
    points: 15,
    difficulty: 'medium',
  },

  // Context Sub-lessons
  {
    id: 's-04',
    lessonSlug: 'net-http-context',
    title: 'Context With Value',
    description:
      'Store a value in a context and read it back, using an unexported key type rather than a string.',
    starterCode: `package main

import (
    "context"
    "fmt"
)

// An unexported key type. A plain string key would collide silently with
// other packages storing the same key on the same context.
type contextKey int

const userKey contextKey = iota

func main() {
    ctx := context.Background()
    ctx = context.WithValue(ctx, userKey, "alice")

    // Read the value back into 'user'. Use the comma-ok form so a missing
    // value is false rather than a panic.

    if !ok {
        fmt.Println("no user in context")
        return
    }
    fmt.Println(user)
}`,
    expectedOutput: 'alice',
    hints: [
      'ctx.Value(userKey) returns an any, so you need a type assertion',
      'user, ok := ctx.Value(userKey).(string)',
    ],
    points: 15,
    difficulty: 'easy',
  },

  // Structs
  {
    id: 'b-21',
    lessonSlug: 'structs',
    title: 'Declare a Struct',
    description:
      'Declare a Book struct with Title and Pages fields, then create one and print its title.',
    starterCode: `package main

import "fmt"

// Declare a Book struct with a Title string and a Pages int.


func main() {
    // Create a Book with the title "Dune" and 412 pages,
    // using field names rather than positional values.

    fmt.Println(b.Title)
}`,
    expectedOutput: 'Dune',
    testCode: `package main

import "testing"

func TestBookStruct(t *testing.T) {
	b := Book{Title: "Dune", Pages: 412}
	if b.Title != "Dune" || b.Pages != 412 {
		t.Errorf("input (Book{Title: 'Dune', Pages: 412}): expected Title 'Dune' and Pages 412, got Title %q, Pages %d", b.Title, b.Pages)
	}
}`,
    executionMode: 'test',
    hints: [
      'A struct declaration is `type Name struct { ... }`, with each field written as `FieldName FieldType`',
      'Build it with a composite literal that names each field: `Book{Title: ..., Pages: ...}`',
      'The title and page count are in the description above',
    ],
    points: 15,
    difficulty: 'easy',
  },
  {
    id: 'b-22',
    lessonSlug: 'structs',
    title: 'Value or Pointer Receiver',
    description:
      'One of these methods does nothing. Fix it so the discount is actually applied.',
    starterCode: `package main

import "fmt"

type Product struct {
    Name  string
    Price float64
}

// This method is meant to halve the price, but it does not work.
// The receiver gets a copy, so the write is thrown away on return.
// Change it so the change sticks.
func (p Product) Discount() {
    p.Price = p.Price / 2
}

func main() {
    item := Product{Name: "Desk", Price: 200}
    item.Discount()
    fmt.Println(item.Price)
}`,
    expectedOutput: '100',
    testCode: `package main

import "testing"

func TestProductDiscount(t *testing.T) {
	item := Product{Name: "Desk", Price: 200}
	item.Discount()
	if item.Price != 100 {
		t.Errorf("input (Product{Price: 200}): expected price 100 after Discount(), got %.2f (method receiver must be a pointer)", item.Price)
	}
}`,
    executionMode: 'test',
    hints: [
      'A value receiver operates on a copy of the struct',
      'Change (p Product) to (p *Product) so the method has the original',
      'You do not need to change the call: Go takes the address for you',
    ],
    points: 25,
    difficulty: 'medium',
  },
  {
    id: 'b-23',
    lessonSlug: 'structs',
    title: 'Embedding',
    description:
      'Embed one struct in another and call the promoted method on the outer type.',
    starterCode: `package main

import "fmt"

type Engine struct {
    Horsepower int
}

func (e Engine) Start() string {
    return "engine started"
}

type Car struct {
    // Embed Engine here, with no field name, so Car gets Start().

    Make string
}

func main() {
    c := Car{Engine: Engine{Horsepower: 300}, Make: "Saab"}

    // Call Start on c directly, not through c.Engine.
    fmt.Println(...)
}`,
    expectedOutput: 'engine started',
    testCode: `package main

import "testing"

func TestCarEmbedding(t *testing.T) {
	c := Car{Engine: Engine{Horsepower: 300}, Make: "Saab"}
	if got := c.Start(); got != "engine started" {
		t.Errorf("input (Car with embedded Engine): expected c.Start() to return 'engine started', got %q", got)
	}
}`,
    executionMode: 'test',
    hints: [
      'An embedded field is written as just the type name, with no field name',
      'Embedded methods are promoted, so c.Start() works',
    ],
    points: 20,
    difficulty: 'medium',
  },

  // Interfaces
  {
    id: 'b-24',
    lessonSlug: 'interfaces',
    title: 'Satisfy an Interface',
    description:
      'Give Square the method it needs to satisfy Shape. Nothing declares the relationship — the methods are the whole contract.',
    starterCode: `package main

import "fmt"

type Shape interface {
    Area() float64
}

type Square struct {
    Side float64
}

// Give Square an Area method so it satisfies Shape.
// Note that you do not write "implements" anywhere.


func main() {
    var s Shape = Square{Side: 4}
    fmt.Println(s.Area())
}`,
    expectedOutput: '16',
    testCode: `package main

import "testing"

func TestSquareSatisfiesShape(t *testing.T) {
	var s Shape = Square{Side: 4}
	if got := s.Area(); got != 16 {
		t.Errorf("input (Square{Side: 4}): expected Area() 16, got %.2f", got)
	}
}`,
    executionMode: 'test',
    hints: ['func (s Square) Area() float64 { ... }', 'Return s.Side * s.Side'],
    points: 20,
    difficulty: 'easy',
  },
  {
    id: 'b-25',
    lessonSlug: 'interfaces',
    title: 'Type Switch',
    description:
      'Write a function that reports what type it was given, using a type switch.',
    starterCode: `package main

import "fmt"

func describe(v any) string {
    // Return "int" for an int, "string" for a string,
    // and "other" for anything else.

}

func main() {
    fmt.Println(describe(42))
    fmt.Println(describe("hi"))
    fmt.Println(describe(3.5))
}`,
    expectedOutput: 'int\nstring\nother',
    testCode: `package main

import "testing"

func TestDescribeInt(t *testing.T) {
	if got := describe(42); got != "int" {
		t.Errorf("input (42): expected 'int', got %q", got)
	}
}

func TestDescribeString(t *testing.T) {
	if got := describe("hi"); got != "string" {
		t.Errorf("input ('hi'): expected 'string', got %q", got)
	}
}

func TestDescribeOther(t *testing.T) {
	if got := describe(3.5); got != "other" {
		t.Errorf("input (3.5): expected 'other', got %q", got)
	}
}`,
    executionMode: 'test',
    hints: [
      'switch v.(type) { case int: ... }',
      'The default case handles everything you did not list',
    ],
    points: 25,
    difficulty: 'medium',
  },
  {
    id: 'b-26',
    lessonSlug: 'interfaces',
    title: 'The Nil Interface Trap',
    description:
      'This program reports a failure that never happened. Work out why, and fix it.',
    starterCode: `package main

import "fmt"

type ValidationError struct{}

func (e *ValidationError) Error() string { return "invalid" }

// This is meant to report success, but the caller sees a failure.
// An interface is nil only when its type AND its value are empty,
// and returning a typed nil pointer leaves the type half filled in.
func validate(ok bool) error {
    var err *ValidationError
    if !ok {
        err = &ValidationError{}
    }
    return err
}

func main() {
    if err := validate(true); err != nil {
        fmt.Println("failed:", err)
    } else {
        fmt.Println("passed")
    }
}`,
    expectedOutput: 'passed',
    testCode: `package main

import "testing"

func TestValidateSuccess(t *testing.T) {
	if err := validate(true); err != nil {
		t.Errorf("input (true): expected nil error, got non-nil %v (check typed nil pointer trap)", err)
	}
}

func TestValidateFailure(t *testing.T) {
	if err := validate(false); err == nil {
		t.Errorf("input (false): expected non-nil error, got nil")
	}
}`,
    executionMode: 'test',
    hints: [
      'The returned interface holds (*ValidationError, nil), which is not nil',
      'Return the literal nil on the success path rather than a typed nil pointer',
      'Restructure validate so it returns &ValidationError{} or nil directly',
    ],
    points: 30,
    difficulty: 'hard',
  },

  // Race conditions: this lesson had no exercise.
  {
    id: 'p-04',
    lessonSlug: 'race-conditions',
    title: 'Fix the Data Race',
    description:
      'Four goroutines increment a counter a thousand times each. The total should be 4000 and usually is not. Fix it.',
    starterCode: `package main

import (
    "fmt"
    "sync"
)

func main() {
    var wg sync.WaitGroup
    counter := 0
    var mu sync.Mutex // TODO: guard the increment

    // counter++ is three operations: read, add, write. Two goroutines
    // interleaving them lose an update, and nothing reports it.
    //
    // Guard the increment with a sync.Mutex. Lock before touching the
    // counter and unlock after, so only one goroutine is inside at a time.

    for i := 0; i < 4; i++ {
        wg.Add(1)
        go func() {
            defer wg.Done()
            for j := 0; j < 1000; j++ {
                counter++
            }
        }()
    }

    wg.Wait()
    fmt.Println(counter)
}`,
    expectedOutput: '4000',
    hints: [
      'Declare a var mu sync.Mutex alongside the counter',
      'mu.Lock() before counter++ and mu.Unlock() after',
      'defer mu.Unlock() works too, but inside the inner loop, not the goroutine',
      'Run it with `go run -race .` to see the detector name the conflict',
      'sync/atomic is the other answer here, and atomic.AddInt64 is faster for a single counter',
    ],
    points: 30,
    difficulty: 'hard',
  },

  // Packages and imports: the overview lesson had no exercise of its own.
  {
    id: 'b-27',
    lessonSlug: 'packages-imports',
    title: 'Exported or Not',
    description:
      'In Go, capitalisation decides visibility. Fix the names so the program compiles and prints what it should.',
    starterCode: `package main

import (
    "fmt"
    "strings"
)

// Go has no public or private keyword. An identifier starting with a
// capital letter is exported and visible to other packages; a lowercase
// one is not. Inside a single package everything is reachable either way,
// but the convention still tells a reader what is meant to be used.

// This helper is meant to be part of the package's public surface.
// Rename it so it is exported.
func shout(text string) string {
    return strings.ToUpper(text) + "!"
}

// This one is an internal detail and should stay unexported.
// Rename it so it is not exported.
func Trim(text string) string {
    return strings.TrimSpace(text)
}

func main() {
    fmt.Println(Shout(trim("  hello  ")))
}`,
    expectedOutput: 'HELLO!',
    hints: [
      'Exported means the first letter is a capital: shout becomes Shout',
      'Unexported means it starts lowercase: Trim becomes trim',
      'main is calling Shout and trim already, so the names have to match',
      'strings.ToUpper and strings.TrimSpace are doing the actual work',
    ],
    points: 15,
    difficulty: 'easy',
  },
];

// Helper to get challenges for a lesson
export function getChallengesForLesson(lessonSlug: string): CodeChallenge[] {
  return challenges.filter((c) => c.lessonSlug === lessonSlug);
}

// Helper to get total possible points per module
export function getModulePoints(moduleId: string): number {
  const moduleLessonMap: Record<string, string[]> = {
    // These are lesson slugs, matching challenge.lessonSlug. They were once
    // written with a 'basics-' prefix that no challenge has ever used, which
    // made this module score zero.
    basics: [
      'hello-world',
      'variables-types',
      'functions',
      'control-flow',
      'packages-imports',
      'structs',
      'interfaces',
    ],
    'typescript-to-go': [
      'type-system-comparison',
      'zero-values',
      'error-handling',
    ],
    quirks: ['values-vs-pointers', 'slices-arrays-maps', 'defer-panic-recover'],
    gc: ['how-gc-works', 'escape-analysis', 'gc-friendly-code'],
    concurrency: ['goroutines-101', 'channels', 'select-statement'],
    parallelism: ['waitgroup-mutex', 'sync-atomic'],
    testing: ['testing-package', 'table-tests', 'benchmarks'],
    webservices: ['net-http-basics', 'rest-apis', 'middleware'],
    stdlib: ['fmt-strings-strconv', 'encoding-packages', 'net-http-context'],
    packages: ['web-frameworks', 'orms-db', 'utilities'],
    polish: ['profiling', 'security', 'deployment'],
  };

  const lessonSlugs = moduleLessonMap[moduleId] || [];
  return challenges
    .filter((c) => lessonSlugs.includes(c.lessonSlug))
    .reduce((sum, c) => sum + c.points, 0);
}

export const TOTAL_POINTS = challenges.reduce((sum, c) => sum + c.points, 0);
