export interface Principle {
  title: string;
  detail: string;
}

/**
 * Working principles. Keep them to practices the public repositories and
 * release notes show, and qualify anything that is not verified.
 */
export const PRINCIPLES: Principle[] = [
  {
    title: 'Define the change',
    detail:
      'I start with the person using the product. I write down what they should be able to do, which interfaces must stay stable and what would count as a failure.',
  },
  {
    title: 'Assign bounded work',
    detail:
      'I choose a model based on capability and cost. Each coding agent gets a specific task, the files it owns, a test to satisfy and a point to stop.',
  },
  {
    title: 'Review the result',
    detail:
      'I inspect the diff across service and UI boundaries, challenge assumptions and send regressions back with a reproducible example.',
  },
  {
    title: 'Decide what ships',
    detail:
      'I check the release against the original task. I record the environments tested and call out anything that still needs a device or a human playtest.',
  },
];
