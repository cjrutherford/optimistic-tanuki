import { Router } from '@angular/router';

// Navigation info lives only for this transition. Never put private searches
// in a URL, persistent storage or the browser's history state.
export class PickerContext {
  private returnNavigation?: number;
  private readonly expires = Date.now() + 5 * 60_000;

  constructor(
    readonly owner: string,
    readonly recipient: string,
    public query: string
  ) {}

  clear() {
    this.query = '';
    this.returnNavigation = undefined;
  }

  allowReturn(id: number) {
    this.returnNavigation = id;
  }

  static consume(router: Router, owner?: string) {
    const navigation = router.getCurrentNavigation();
    const previous = navigation?.previousNavigation?.extras.info;
    const context =
      navigation?.trigger === 'popstate' &&
      previous instanceof PickerContext &&
      previous.returnNavigation === navigation.id
        ? previous
        : this.current(router);
    if (!context) return;
    const query =
      context.owner === owner && Date.now() < context.expires
        ? context.query
        : undefined;
    context.clear();
    return query;
  }

  static current(router: Router) {
    const info = router.getCurrentNavigation()?.extras.info;
    return info instanceof PickerContext ? info : undefined;
  }
}
