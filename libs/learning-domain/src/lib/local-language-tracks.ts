import { ProgramTrack } from './learning-domain';

// Local toolchains have no runner manifest. The quiz is the graded activity.
const courses = [
  {
    language: 'zig',
    name: 'Zig',
    outcome:
      'Build a capacity checker using typed integers, slices and explicit error handling.',
    introduction: [
      {
        slug: 'purpose',
        title: 'Why Zig makes you spell things out',
        prompt: 'Why is a message visible when main returns void?',
        choices: [
          'void prints the message',
          'Writing to the terminal is an action inside main',
          'The import writes every string',
        ],
        key: 1,
      },
      {
        slug: 'names',
        title: 'Give the sign a number',
        prompt: 'Which change affects only the wording?',
        choices: [
          'Change 12 to 10',
          'Remove the value from the bundle',
          'Change Seats inside the quotes to Places',
        ],
        key: 2,
      },
      {
        slug: 'calculation',
        title: 'Follow a count as it changes',
        prompt:
          'What does the second of two consecutive inside = inside + 1 instructions read if inside began at 4?',
        choices: ['5', '4', '12'],
        key: 0,
      },
      {
        slug: 'decisions',
        title: 'Decide before subtracting',
        prompt:
          'Which input distinguishes greater than from greater than or equal to when seats is 12?',
        choices: ['11', '12', '13'],
        key: 1,
      },
    ],
    lessons: [
      {
        slug: 'capacity',
        title: 'How Zig works · Count open seats',
        prompt: 'Which declaration allows the count to change?',
        choices: [
          'const taken: u16 = 5;',
          'var taken: u16 = 5;',
          'const taken = 5;',
        ],
        key: 1,
      },
      {
        slug: 'function',
        title: 'Give the calculation a contract',
        prompt: 'What does the final u16 in the function signature describe?',
        choices: [
          'The result type',
          'The number of inputs',
          'The largest allowed seat count',
        ],
        key: 0,
      },
      {
        slug: 'slice',
        title: 'Add group reservations',
        prompt:
          'What happens to the slice when a fourth group of 2 is added to the array before the call?',
        choices: [
          'It still has length three',
          'The function needs a new parameter type',
          'It includes all four values',
        ],
        key: 2,
      },
      {
        slug: 'errors',
        title: 'Reject overbooking',
        prompt: 'Why check the count before subtracting?',
        choices: [
          'A negative difference cannot fit in u16',
          'catch always runs after subtraction',
          'An error automatically fixes the count',
        ],
        key: 0,
      },
      {
        slug: 'door',
        title: 'Project · Decide which groups fit',
        prompt: 'With 10 places, what remains after groups of 11, 2 and 6?',
        choices: ['0', '2', '10'],
        key: 1,
      },
      {
        slug: 'records',
        title: 'Model a room as a value',
        prompt: 'Which parameter allows book to update its receiver?',
        choices: ['self: Room', 'self: u16', 'self: *Room'],
        key: 2,
      },
      {
        slug: 'search',
        title: 'Find a room without inventing a sentinel',
        prompt: 'What should find return for an empty slice?',
        choices: ['0', 'null', 'The group size'],
        key: 1,
      },
      {
        slug: 'parse',
        title: 'Parse a request before changing state',
        prompt: 'Why is 70000 invalid here?',
        choices: [
          'It exceeds the chosen integer type',
          'Base ten excludes zero',
          'The text is too short',
        ],
        key: 0,
      },
      {
        slug: 'invariants',
        title: 'Test a rejected reservation',
        prompt: 'Which assertion detects a change during rejection?',
        choices: [
          'Check only the error name',
          'Check only the initial capacity',
          'Check that left is still 4',
        ],
        key: 2,
      },
      {
        slug: 'dispatch',
        title: 'Independent project · Assign a waiting list',
        prompt: 'Which mistake can charge two rooms for one group?',
        choices: [
          'Skipping a zero request',
          'Omitting break after admission',
          'Counting rejected groups',
        ],
        key: 1,
      },
    ],
  },
  {
    language: 'nim',
    name: 'Nim',
    outcome:
      'Write a temperature report using procedures, sequences and optional values.',
    introduction: [
      {
        slug: 'purpose',
        title: 'Why Nim cares about the shape of a page',
        prompt: 'How would you display the word echo?',
        choices: ['echo', 'echo "echo"', '"echo"'],
        key: 1,
      },
      {
        slug: 'names',
        title: 'Tell a reading from its label',
        prompt: 'What does Nim infer from let reading = 18?',
        choices: [
          'A whole number',
          'The letters reading',
          'Text containing the digits 18',
        ],
        key: 0,
      },
      {
        slug: 'calculation',
        title: 'Keep yesterday and calculate today',
        prompt: 'When is raw + 2 evaluated here?',
        choices: [
          'Every time raw changes',
          'Only when echo runs',
          'When corrected is created',
        ],
        key: 2,
      },
      {
        slug: 'decisions',
        title: 'Make the indentation tell the truth',
        prompt:
          'How can you make Close vent run every morning while keeping Cover plants conditional?',
        choices: [
          'Add more spaces before Close vent',
          'Move its echo to the left edge',
          'Change 5 to 4',
        ],
        key: 1,
      },
    ],
    lessons: [
      {
        slug: 'reading',
        title: 'How Nim works · Print a temperature',
        prompt: 'What does echo 5, " C" display?',
        choices: ['5, C', '"5 C"', '5 C'],
        key: 2,
      },
      {
        slug: 'convert',
        title: 'Convert a reading',
        prompt: 'What is the type of fahrenheit(5.0)?',
        choices: ['int', 'float', 'string'],
        key: 1,
      },
      {
        slug: 'sequence',
        title: 'Collect warm days',
        prompt: 'Which condition keeps 20 as well as higher values?',
        choices: ['day >= 20', 'day > 20', 'day == 20'],
        key: 0,
      },
      {
        slug: 'missing',
        title: 'Distinguish a missing reading from zero',
        prompt: 'Which value means no reading was recorded?',
        choices: ['some(0)', 'none(int)', 'some(-1)'],
        key: 1,
      },
      {
        slug: 'summary',
        title: 'Project · Summarize a week',
        prompt: 'What is the divisor for four days with one missing reading?',
        choices: ['4', '1', '3'],
        key: 2,
      },
      {
        slug: 'objects',
        title: 'Keep the day with the reading',
        prompt: 'What should remain attached to a temperature when filtering?',
        choices: ['Its day label', 'Its old list length', 'The average'],
        key: 0,
      },
      {
        slug: 'parse',
        title: 'Turn sensor text into a reading',
        prompt: 'Which part turns an invalid integer into absence?',
        choices: ['strip alone', 'The for loop', 'The ValueError handler'],
        key: 2,
      },
      {
        slug: 'change',
        title: 'Follow a collection through a procedure',
        prompt: 'How do you make the changes visible to the caller?',
        choices: [
          'Return only the list length',
          'Accept a var parameter and update writable entries',
          'Bind every reading with let',
        ],
        key: 1,
      },
      {
        slug: 'checks',
        title: 'Test an average without rounding it',
        prompt: 'Which case exposes counting a missing day as zero?',
        choices: [
          'One absent reading',
          'One real zero',
          'Two positive readings',
        ],
        key: 0,
      },
      {
        slug: 'streak',
        title: 'Independent project · Detect a warm spell',
        prompt: 'Why keep the missing entries until the loop?',
        choices: [
          'They are always warm',
          'They increase the best run',
          'They mark breaks between runs',
        ],
        key: 2,
      },
    ],
  },
  {
    language: 'mojo',
    name: 'Mojo with Python',
    outcome:
      'Call Python modules from Mojo and combine a typed calculation with Python statistics.',
    introduction: [
      {
        slug: 'purpose',
        title: 'Why combine Python and Mojo?',
        prompt: 'Why is the print line indented in this Mojo file?',
        choices: [
          'To put spaces in the output',
          'To load Python',
          'To place it inside main',
        ],
        key: 2,
      },
      {
        slug: 'names',
        title: 'Choose a name and a kind of value',
        prompt: 'What does Int tell the compiler?',
        choices: [
          'The value is a whole number',
          'The box holds three things',
          'The word boxes should be printed',
        ],
        key: 0,
      },
      {
        slug: 'calculation',
        title: 'Separate the calculation from the label',
        prompt: 'Which edit would display the formula as words and symbols?',
        choices: [
          'print(total)',
          'print("boxes * jars_per_box")',
          'print(boxes * jars_per_box)',
        ],
        key: 1,
      },
      {
        slug: 'decisions',
        title: 'Check an order before you count it',
        prompt:
          'Which count tests the difference between rejecting negative orders and rejecting all orders of zero or fewer?',
        choices: ['-1', '1', '0'],
        key: 2,
      },
    ],
    lessons: [
      {
        slug: 'main',
        title: 'How Mojo works with Python · Compare two entry points',
        prompt: 'Where does execution start in this Mojo example?',
        choices: [
          'Inside main',
          'On the first import only',
          'At the last print in the file',
        ],
        key: 0,
      },
      {
        slug: 'typed',
        title: 'Write a typed helper',
        prompt: 'What does units(2, 9) return?',
        choices: ['11', 'Nothing', '18'],
        key: 2,
      },
      {
        slug: 'import',
        title: 'Call the Python standard library',
        prompt: 'Which call loads the Python math module?',
        choices: [
          'Python.isqrt("math")',
          'Python.import_module("math")',
          'math.import_module(81)',
        ],
        key: 1,
      },
      {
        slug: 'values',
        title: 'Move values across the boundary',
        prompt: 'Which value is the median of 4, 20 and 7?',
        choices: ['20', '4', '7'],
        key: 2,
      },
      {
        slug: 'report',
        title: 'Project · Compare shipment sizes',
        prompt:
          'Which change affects the aggregation while leaving shipment totals intact?',
        choices: [
          'Replace median with mean',
          'Double the box size',
          'Remove the last shipment',
        ],
        key: 0,
      },
      {
        slug: 'loop',
        title: 'Accumulate counts in Mojo',
        prompt: 'What does total hold after two passes?',
        choices: ['12', '18', '36'],
        key: 1,
      },
      {
        slug: 'policy',
        title: 'Separate bad counts from empty boxes',
        prompt: 'Which combination is valid?',
        choices: [
          'Zero boxes of size 6',
          'Two boxes of size 0',
          'Minus one box of size 6',
        ],
        key: 0,
      },
      {
        slug: 'python-data',
        title: 'Read a structured Python result',
        prompt: 'Which expression selects the values after decoding?',
        choices: ['report.units()', 'json["units"]', 'report["units"]'],
        key: 2,
      },
      {
        slug: 'parity',
        title: 'Cross-check a calculation with Python',
        prompt: 'What additional check would catch the shortened range?',
        choices: [
          'Sum the same list again',
          'Assert the original total is 14',
          'Print both results on one line',
        ],
        key: 1,
      },
      {
        slug: 'audit',
        title: 'Independent project · Audit a shipment batch',
        prompt: 'Why test accepted before calling median?',
        choices: [
          'An empty collection has no median',
          'Python rejects zero values',
          'The import depends on the count',
        ],
        key: 0,
      },
    ],
  },
  {
    language: 'kotlin',
    name: 'Kotlin',
    outcome:
      'Create a shopping list summary using nullable values, data classes and collection operations.',
    introduction: [
      {
        slug: 'purpose',
        title: 'Why Kotlin asks what could go wrong',
        prompt: 'Why compile again after editing Main.kt?',
        choices: [
          'To change the name of the file',
          'Java runs the instructions in the built package',
          'To install a new JVM',
        ],
        key: 1,
      },
      {
        slug: 'names',
        title: 'Give a product a stable name',
        prompt:
          'What would println("item") show after you change Tea to Coffee?',
        choices: ['item', 'Coffee', '$item'],
        key: 0,
      },
      {
        slug: 'calculation',
        title: 'Count cups without changing the price',
        prompt:
          'What does the expression inside the template produce when cups is 4?',
        choices: ['4 cents', '125', '500'],
        key: 2,
      },
      {
        slug: 'decisions',
        title: 'Give a missing name a meaning',
        prompt: 'Which supplied value selects the fallback in name ?: "Guest"?',
        choices: ['Empty text', 'null', 'The text "null"'],
        key: 1,
      },
    ],
    lessons: [
      {
        slug: 'main',
        title: 'How Kotlin works · Label an item',
        prompt: 'Which keyword allows reassignment?',
        choices: ['val', 'var', 'fun'],
        key: 1,
      },
      {
        slug: 'subtotal',
        title: 'Calculate a line total',
        prompt: 'What does subtotal(75, 4) return?',
        choices: ['300', '79', '75'],
        key: 0,
      },
      {
        slug: 'nullable',
        title: 'Handle a missing quantity',
        prompt: 'Which input uses the fallback?',
        choices: ['"0"', '"12"', '"two"'],
        key: 2,
      },
      {
        slug: 'items',
        title: 'Group fields with a data class',
        prompt: 'Which operation builds a list of names from the items?',
        choices: [
          'map { it.name }',
          'filter { it.count > 0 }',
          'sumOf { it.count }',
        ],
        key: 0,
      },
      {
        slug: 'receipt',
        title: 'Project · Total a basket',
        prompt: 'What is the total when all quantities are zero?',
        choices: ['A null result', '0 cents', 'The sum of the prices'],
        key: 1,
      },
      {
        slug: 'copy',
        title: 'Update an item without losing the original',
        prompt: 'Which expression preserves the count but changes the price?',
        choices: [
          'original.copy(count = 90)',
          'original.cents = 90',
          'original.copy(cents = 90)',
        ],
        key: 2,
      },
      {
        slug: 'result',
        title: 'Represent a rejected order',
        prompt: 'What distinguishes a free order from a rejected one?',
        choices: [
          'The printed line number',
          'The Order variant',
          'A negative price',
        ],
        key: 1,
      },
      {
        slug: 'group',
        title: 'Combine repeated basket lines',
        prompt: 'What is the size of the original tea group?',
        choices: ['2 lines', '6 lines', '1 line'],
        key: 0,
      },
      {
        slug: 'test',
        title: 'Check a discount boundary',
        prompt: 'Which input separates > from >= at the threshold?',
        choices: ['499', '501', '500'],
        key: 2,
      },
      {
        slug: 'checkout',
        title: 'Independent project · Validate a checkout',
        prompt: 'What should checkout return for "3" and "bad"?',
        choices: [
          '0 rejected, 375 cents',
          '1 rejected, 375 cents',
          '1 rejected, 325 cents',
        ],
        key: 1,
      },
    ],
  },
  {
    language: 'gleam',
    name: 'Gleam',
    outcome:
      'Process scores using pipelines, lists, pattern matching and Result.',
    introduction: [
      {
        slug: 'purpose',
        title: 'Why Gleam keeps the original score',
        prompt: 'Which part tells Gleam where to find println?',
        choices: [
          'The text Ready',
          'The braces around main',
          'The io name introduced by the import',
        ],
        key: 2,
      },
      {
        slug: 'names',
        title: 'Join words without losing the originals',
        prompt: 'Which operation creates the longer message?',
        choices: [
          'Joining two strings with <>',
          'Importing io',
          'Displaying the team',
        ],
        key: 0,
      },
      {
        slug: 'calculation',
        title: 'Keep two versions of a score',
        prompt:
          'What is handed to the outer println in io.println(int.to_string(after))?',
        choices: [
          'The int module',
          'The text representation of the score',
          'The addition instruction',
        ],
        key: 1,
      },
      {
        slug: 'decisions',
        title: 'Choose a message for every outcome',
        prompt: 'Why put the underscore last?',
        choices: [
          'It converts a score to text',
          'It only matches positive numbers',
          'It would otherwise take the cases meant for more specific rules',
        ],
        key: 2,
      },
    ],
    lessons: [
      {
        slug: 'main',
        title: 'How Gleam works · Print the scoreboard title',
        prompt: 'Which module provides println?',
        choices: ['gleam/list', 'practice/test', 'gleam/io'],
        key: 2,
      },
      {
        slug: 'pipe',
        title: 'Pass a score through a pipeline',
        prompt: 'What goes into int.to_string after a single bonus on 4?',
        choices: ['4', '6', '"4"'],
        key: 1,
      },
      {
        slug: 'filter',
        title: 'Keep qualifying scores',
        prompt: 'How many qualify from [5, 5, 4] using >= 5?',
        choices: ['2', '1', '3'],
        key: 0,
      },
      {
        slug: 'result',
        title: 'Parse a score safely',
        prompt: 'What happens if you omit the Error branch?',
        choices: [
          'The value becomes zero',
          'The compiler reports a missing case',
          'The input is ignored automatically',
        ],
        key: 1,
      },
      {
        slug: 'round',
        title: 'Project · Score a round',
        prompt: 'What does an empty list produce with this fold?',
        choices: ['An error', 'The last score', 'The initial total of 0'],
        key: 2,
      },
      {
        slug: 'variants',
        title: 'Give a skipped round a name',
        prompt: 'Which pattern makes a score available in the branch?',
        choices: ['Played(n)', 'Skipped', 'Pending'],
        key: 0,
      },
      {
        slug: 'guards',
        title: 'Reject invalid scores with a guard',
        prompt: 'Which input reaches Error rather than Ok?',
        choices: ['"12"', '"-3"', '"five"'],
        key: 2,
      },
      {
        slug: 'recursive',
        title: 'Trace the first valid score',
        prompt: 'What ensures the recursion terminates?',
        choices: [
          'The first score must be positive',
          'Each retry removes one entry',
          'The input is sorted',
        ],
        key: 1,
      },
      {
        slug: 'pair',
        title: 'Track two results in one fold',
        prompt: 'If the state is #(5, 2), what follows an invalid entry?',
        choices: ['#(5, 3)', '#(0, 3)', '#(6, 2)'],
        key: 0,
      },
      {
        slug: 'standings',
        title: 'Independent project · Publish a round summary',
        prompt: 'What does ["skip", "0", "20"] produce?',
        choices: [
          '0 points and 2 rejections',
          '20 points and 0 rejections',
          '0 points and 1 rejection',
        ],
        key: 2,
      },
    ],
  },
];

export const localLanguageTracks: ProgramTrack[] = courses.map(
  ({ language, name, outcome, introduction, lessons }): ProgramTrack => {
    const id = `${language}-foundations`;
    const offeringId = `${id}-100-core`;
    const lessonId = (slug: string) => `${id}-${slug}`;
    const modules = [
      {
        slug: 'before-the-project',
        title: 'Start here · Read your first program',
        entries: introduction,
      },
      {
        slug: 'first-steps',
        title: 'Start the project',
        entries: lessons.slice(0, 2),
      },
      {
        slug: 'practice',
        title: 'Practice and project',
        entries: lessons.slice(2, 5),
      },
      {
        slug: 'applied',
        title: 'Working with data',
        entries: lessons.slice(5, 8),
      },
      {
        slug: 'verification',
        title: 'Checks and independent project',
        entries: lessons.slice(8),
      },
    ];
    return {
      id,
      displayName: name,
      subjectIds: ['programming'],
      supportedLanguageIds: [language],
      contentCollection: language,
      focuses: [
        { id: `${id}-focus`, displayName: name, subjectIds: ['programming'] },
      ],
      offerings: [
        {
          id: offeringId,
          type: 'course',
          displayName: name,
          description: `${outcome} Run examples on your computer and take graded quizzes here.`,
          audience:
            'Beginning programmers with a computer and permission to install a local toolchain.',
          outcome,
          subjectId: 'programming',
          level: 100,
          credits: 1,
          outcomeTags: ['foundations', language, 'local-practice'],
          status: 'published',
          modules: modules.map((module) => ({
            id: `${id}-${module.slug}`,
            title: module.title,
            lessons: module.entries.map(({ title, slug }) => ({
              id: lessonId(slug),
              title,
              slug,
              content: [
                {
                  format: 'file-variant',
                  sourcePath: `src/content/modules/${module.slug}/${slug}.md`,
                },
              ],
            })),
          })),
          activities: modules
            .flatMap((module) => module.entries)
            .map(({ slug, prompt, choices, key }) => ({
              type: 'quiz.mcq',
              id: `${lessonId(slug)}-quiz`,
              lessonId: lessonId(slug),
              prompt,
              options: choices.map((text, index) => ({
                id: String(index + 1),
                text,
              })),
              correctOptionIds: [String(key + 1)],
            })),
        },
      ],
      requirements: {
        id: `${id}-requirements`,
        operator: 'AND',
        children: [{ kind: 'offering', offeringId }],
      },
    };
  }
);
