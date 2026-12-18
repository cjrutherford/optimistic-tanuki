import { Router } from '@angular/router';

// Navigation info lives only for this transition. Never put private searches
// in a URL, persistent storage or the browser's history state.
export class PickerContext {
  constructor(
    readonly owner: string,
    readonly recipient: string,
    readonly query: string
  ) {}

  static current(router: Router) {
    const info = router.getCurrentNavigation()?.extras.info;
    return info instanceof PickerContext ? info : undefined;
  }
}
