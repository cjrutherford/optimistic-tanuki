import {
  Component,
  Input,
  Output,
  EventEmitter,
  OnInit,
  OnDestroy,
  OnChanges,
  SimpleChanges,
  signal,
  computed,
  WritableSignal,
  ViewEncapsulation,
} from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import {
  ColDef,
  GridOptions,
  GridReadyEvent,
  GridApi,
  ModuleRegistry,
  AllCommunityModule,
  themeQuartz,
} from 'ag-grid-community';
import {
  Themeable,
  ThemeColors,
  Personality,
} from '@optimistic-tanuki/theme-lib';
import { takeUntil } from 'rxjs';

// Register AG Grid modules
ModuleRegistry.registerModules([AllCommunityModule]);

/**
 * Theme-aware AG Grid wrapper component with reasonable defaults
 *
 * This component provides:
 * - Automatic theme integration with the application's ThemeService
 * - Reasonable default grid options (pagination, sorting, filtering)
 * - Customizable column definitions
 * - Easy-to-use input bindings
 */
@Component({
  selector: 'otui-ag-grid',
  standalone: true,
  imports: [AgGridAngular],
  templateUrl: './ag-grid-ui.component.html',
  styleUrls: ['./ag-grid-ui.component.scss'],
  encapsulation: ViewEncapsulation.None,
  host: {
    '[class.theme-light]': "theme === 'light'",
    '[class.theme-dark]': "theme === 'dark'",
    '[attr.data-personality]': 'personalityId',
    '[style.--local-background]': 'background',
    '[style.--local-foreground]': 'foreground',
    '[style.--local-accent]': 'accent',
    '[style.--local-border-color]': 'borderColor',
  },
})
export class AgGridUiComponent
  extends Themeable
  implements OnInit, OnDestroy, OnChanges
{
  /** Row data to display in the grid */
  @Input() rowData: any[] = [];

  /** Column definitions for the grid */
  @Input() columnDefs: ColDef[] = [];

  /** Custom grid options (merged with defaults) */
  @Input() gridOptions?: GridOptions;

  /** Optional loading hint; when true the AG Grid loading overlay will be shown */
  @Input() loading?: boolean = false;
  /** Height of the grid (default: 500px) */
  @Input() height = '500px';

  /** Width of the grid (default: 100%) */
  @Input() width = '100%';

  /** Selected rows emitted whenever AG Grid selection changes */
  @Output() selectionChange = new EventEmitter<any[]>();

  /** Grid API instance (available after grid is ready) */
  public gridApi?: GridApi;
  public personalityId = 'classic';

  // Internal signals for reactive data flow
  rowDataSignal: WritableSignal<any[]> = signal([]);
  columnDefsSignal: WritableSignal<ColDef[]> = signal([]);
  private gridOptionsSignal: WritableSignal<GridOptions | undefined> =
    signal(undefined);
  private loadingSignal = signal(false);

  // AG Grid theme instance (created with themeQuartz)
  public gridThemeSignal = signal<any>(themeQuartz);
  private personalitySignal = signal<Personality | null>(null);

  /** Default grid options with reasonable defaults */
  public defaultGridOptions: GridOptions = {
    // Pagination
    pagination: true,
    paginationPageSize: 10,
    paginationPageSizeSelector: [10, 25, 50, 100],

    // Sorting
    // sortingOrder is deprecated at the top-level; move to defaultColDef

    // Filtering
    defaultColDef: {
      sortable: true,
      filter: true,
      resizable: true,
      flex: 1,
      minWidth: 100,
      // recommended place for sortingOrder
      sortingOrder: ['asc', 'desc', null],
    },

    // Selection
    // Use the object form for rowSelection in newer AG Grid versions
    rowSelection: { mode: 'multiRow' },
    // suppressRowClickSelection is deprecated; preserve previous intent via comments

    // Animation
    animateRows: true,

    // Other
    enableCellTextSelection: true,
    ensureDomOrder: true,
    // Off-screen grids must retain their header/cell accessibility structure.
    suppressContentVisibilityAuto: true,
    // Default loading overlay template
    overlayLoadingTemplate:
      '<span class="ag-overlay-loading-center">Loading...</span>',
  };

  /**
   * Theme bridge: AG Grid v35 ships the "Theming API" (`themeQuartz.withParams()`),
   * which accepts plain CSS strings for every color/font param (this is AG Grid's
   * own documented mechanism for wiring in an app's CSS custom properties — see
   * `ColorValue = string | {...}` in ag-grid-community's theming types). Rather
   * than resolving personality colors to concrete hex in JS (the previous
   * approach, sourced from `ThemeColors.accentShades`/`complementaryShades`
   * arrays and duplicated by hand-rolled `isDark` branches), every color/font
   * param below is a `var(--contract-token)` reference straight into the
   * personality contract that `ThemeService` maintains on `documentElement`
   * (see `theme.service.ts` `generatePersonalityCSSVariables()`). AG Grid emits
   * these as literal CSS custom-property values in its generated stylesheet, so
   * they cascade and repaint on personality/mode change for free — no
   * `isDark` branch, no shade-array indexing, and no stale re-render needed.
   *
   * Numeric layout params (`spacing`, `cellHorizontalPadding`, `headerHeight`,
   * `rowHeight`, `borderRadius`, `wrapperBorderRadius`) stay JS-computed from
   * `personality.tokens` multipliers: AG Grid's Theming API types these as
   * `LengthValue` (`number | string | {calc}`), but several *other* derived
   * params in the pre-built theme parts do real arithmetic on them at theme
   * definition time, so handing them an unresolved `var()` string is not
   * something to risk on faith. `colors: ThemeColors` is retained for
   * signature compatibility with `Themeable.applyTheme` even though its
   * concrete hex fields are no longer read here.
   */
  override applyTheme(colors: ThemeColors): void {
    this.background = 'var(--surface)';
    this.foreground = 'var(--foreground)';
    this.accent = 'var(--primary)';
    this.complement = 'var(--secondary)';
    this.borderColor = 'var(--border)';

    const personality = this.getActivePersonality();
    const personalityTokens = personality?.tokens;
    const spacingMultiplier = personalityTokens?.spacingMultiplier || 1;
    const borderRadiusMultiplier =
      personalityTokens?.borderRadiusMultiplier || 1;

    // Create AG Grid theme using the themeQuartz Theming API
    const newTheme = themeQuartz.withParams({
      // Base colors — --ag-background-color -> --surface, --ag-foreground-color
      // -> --foreground, --ag-border-color -> --border, accent/selection -> --primary
      accentColor: 'var(--primary)',
      backgroundColor: 'var(--surface)',
      foregroundColor: 'var(--foreground)',
      borderColor: 'var(--border)',

      // Chrome colors (headers, tool panels, etc) — subtle primary tint over surface
      chromeBackgroundColor:
        'color-mix(in srgb, var(--surface) 92%, var(--primary) 8%)',

      // Header styling
      headerBackgroundColor:
        'color-mix(in srgb, var(--surface) 88%, var(--primary) 12%)',
      headerTextColor: 'var(--foreground)',
      headerCellHoverBackgroundColor:
        'color-mix(in srgb, var(--surface) 90%, var(--primary) 10%)',

      // Row styling
      oddRowBackgroundColor:
        'color-mix(in srgb, var(--surface) 94%, var(--primary) 6%)',
      rowHoverColor:
        'color-mix(in srgb, var(--surface) 90%, var(--primary) 10%)',
      selectedRowBackgroundColor:
        'color-mix(in srgb, var(--surface) 82%, var(--primary) 18%)',

      // Spacing (personality-driven multipliers; not color tokens)
      spacing: Math.max(4, Math.round(6 * spacingMultiplier)),
      cellHorizontalPadding: Math.max(8, Math.round(12 * spacingMultiplier)),
      headerHeight: Math.max(40, Math.round(48 * spacingMultiplier)),
      rowHeight: Math.max(36, Math.round(42 * spacingMultiplier)),

      // Typography — font-family -> --font-body
      fontSize: 14,
      fontFamily: 'var(--font-body, var(--font-family-base, inherit))',

      // Borders (personality-driven multipliers; --border-radius-md already
      // bakes in this same multiplier for CSS consumers, see 'border-radius'
      // below, but AG Grid's numeric theme params need a resolved number)
      borderRadius: Math.max(2, Math.round(4 * borderRadiusMultiplier)),
      wrapperBorderRadius: Math.max(2, Math.round(4 * borderRadiusMultiplier)),
    });

    this.setLocalCSSVariables({
      'header-background':
        'color-mix(in srgb, var(--surface) 88%, var(--primary) 12%)',
      'header-hover-background':
        'color-mix(in srgb, var(--surface) 90%, var(--primary) 10%)',
      'row-background': 'var(--surface)',
      'row-alt-background':
        'color-mix(in srgb, var(--surface) 94%, var(--primary) 6%)',
      'row-hover-background':
        'color-mix(in srgb, var(--surface) 90%, var(--primary) 10%)',
      'row-selected-background':
        'color-mix(in srgb, var(--surface) 82%, var(--primary) 18%)',
      'muted-foreground': 'var(--muted-foreground)',
      'grid-font-size': '14px',
      'font-family': 'var(--font-body, var(--font-family-base, inherit))',
      // Single source of truth: `--border-radius-md` already incorporates the
      // personality's borderRadiusMultiplier (see
      // `theme.service.ts#generatePersonalityBorderRadius`), so re-multiplying
      // it here (the previous `calc(... * borderRadiusMultiplier)`) was double
      // application of the same scale factor.
      'border-radius': 'var(--border-radius-md)',
      'border-width': 'var(--personality-border-width, 1px)',
      shadow:
        this.resolveShadow(personality) ||
        'var(--shadow-sm, 0 1px 2px 0 rgba(0, 0, 0, 0.08))',
      'transition-duration': 'var(--animation-duration-fast, 150ms)',
      easing: 'var(--animation-easing, ease)',
      'action-button-background': 'var(--primary)',
      'action-button-foreground': 'var(--on-primary)',
      'action-button-hover': 'color-mix(in srgb, var(--primary) 88%, black)',
      'action-delete-background': 'var(--danger)',
      'action-delete-hover': 'color-mix(in srgb, var(--danger) 88%, black)',
      'control-background': 'var(--surface)',
      'control-foreground': 'var(--foreground)',
      'control-border': 'var(--border)',
      'focus-ring': 'color-mix(in srgb, var(--primary) 24%, transparent)',
    });

    this.gridThemeSignal.set(newTheme);

    // Apply theme dynamically if grid is already ready
    if (this.gridApi) {
      this.gridApi.setGridOption('theme', newTheme);
      this.gridApi.refreshCells();
    }

    console.log('AG Grid theme applied:', { theme: this.theme });
  }

  /**
   * Called when the grid is ready
   * Stores API reference and applies any initial sizing
   */
  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;

    // Auto-size columns to fit current viewport/content
    if (this.gridApi) {
      try {
        this.gridApi.sizeColumnsToFit();
        this.gridApi.setGridOption('theme', this.gridThemeSignal());
      } catch (e) {
        console.warn('ag-grid: sizeColumnsToFit failed', e);
      }
    }

    // Apply loading state if set
    if (this.loadingSignal()) {
      this.gridApi?.showLoadingOverlay();
    } else {
      this.gridApi?.hideOverlay();
    }

    // Make sure the latest theme is applied if it was loaded before gridReady
    const currentTheme = this.gridThemeSignal();
    if (currentTheme) {
      this.gridApi?.setGridOption('theme', currentTheme);
      if (
        this.gridApi &&
        typeof (this.gridApi as any).refreshCells === 'function'
      ) {
        (this.gridApi as any).refreshCells();
      }
    }

    console.log(
      'ag-grid: onGridReady, displayedRows=',
      this.gridApi?.getDisplayedRowCount()
    );
  }

  onSelectionChanged(): void {
    const selectedRows =
      this.gridApi && typeof this.gridApi.getSelectedRows === 'function'
        ? this.gridApi.getSelectedRows()
        : [];

    this.selectionChange.emit(selectedRows);
  }

  /**
   * Get the merged grid options (defaults + custom)
   */
  mergedGridOptions = computed(() => {
    // prefer explicit values from provided gridOptions, otherwise fall back to signals and defaults
    const provided = this.gridOptionsSignal() || {};
    const theme = this.gridThemeSignal();

    const opts: GridOptions = {
      ...this.defaultGridOptions,
      ...provided,
      // Perform a shallow merge of defaultColDef to avoid overwriting defaults
      defaultColDef: {
        ...(this.defaultGridOptions.defaultColDef || {}),
        ...(provided.defaultColDef || {}),
      },
      // Apply the theme using the new AG Grid API
      theme: theme || themeQuartz,
    } as GridOptions;

    return opts;
  });
  override ngOnInit(): void {
    super.ngOnInit();
    const initialPersonality = this.themeService.getCurrentPersonality();
    if (initialPersonality) {
      this.personalitySignal.set(initialPersonality);
      this.personalityId = initialPersonality.id;
    }
    this.themeService.personality$
      .pipe(takeUntil(this.destroy$))
      .subscribe((personality) => {
        if (!personality) {
          return;
        }
        this.personalitySignal.set(personality);
        this.personalityId = personality.id;

        if (this.themeColors) {
          this.applyTheme(this.themeColors);
        }
      });

    // Initialize signals with current input values
    this.rowDataSignal.set(this.rowData || []);
    this.columnDefsSignal.set(this.columnDefs || []);
    this.gridOptionsSignal.set(this.gridOptions);
    this.loadingSignal.set(!!this.loading);
    console.log('ag-grid: ngOnInit', {
      rowData: this.rowData?.length,
      columnDefs: this.columnDefs?.length,
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['rowData']) {
      this.rowDataSignal.set(this.rowData || []);
      console.log('ag-grid: rowData updated', (this.rowData || []).length);
    }
    if (changes['columnDefs']) {
      this.columnDefsSignal.set(this.columnDefs || []);
      console.log(
        'ag-grid: columnDefs updated',
        (this.columnDefs || []).length
      );
    }
    if (changes['gridOptions']) {
      this.gridOptionsSignal.set(this.gridOptions);
      console.log('ag-grid: gridOptions updated');
    }
    if (changes['loading']) {
      this.loadingSignal.set(!!this.loading);
      // If grid is already ready, show/hide overlay immediately
      if (this.gridApi) {
        if (this.loadingSignal()) {
          this.gridApi.showLoadingOverlay();
        } else {
          this.gridApi.hideOverlay();
        }
      }
    }
  }

  private getActivePersonality(): Personality | null {
    return (
      this.personalitySignal() || this.themeService.getCurrentPersonality()
    );
  }

  private resolveShadow(personality: Personality | null): string {
    const shadowIntensity = personality?.tokens?.shadowIntensity || 'medium';

    if (shadowIntensity === 'none') {
      return 'none';
    }

    return shadowIntensity === 'subtle'
      ? 'var(--shadow-sm, 0 1px 2px 0 rgba(0, 0, 0, 0.08))'
      : shadowIntensity === 'dramatic'
      ? 'var(--shadow-lg, 0 10px 15px -3px rgba(0, 0, 0, 0.2))'
      : 'var(--shadow-md, 0 4px 6px -1px rgba(0, 0, 0, 0.12))';
  }
}
