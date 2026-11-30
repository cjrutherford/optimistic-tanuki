import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  OwnerPageHeaderComponent,
  OwnerStateComponent,
} from '@optimistic-tanuki/owner-page-ui';
import { TownContextService } from '../../services/town-context.service';
import {
  CommunityOpsEntity,
  EntityTypeFilter,
  SummaryMetric,
} from './community-ops.model';
import { CommunityOpsDataService } from './community-ops-data.service';
import { CommunityOpsJournalService } from './community-ops-journal.service';
import { OpsEntityDetailComponent } from './ops-entity-detail.component';
import { TOWN_OPS_STYLES } from './community-ops.styles';

/** Communities and their members: browse, pivot, and keep a journal. */
@Component({
  selector: 'app-town-communities',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    OpsEntityDetailComponent,
    OwnerPageHeaderComponent,
    OwnerStateComponent,
  ],
  template: `
    <section class="ops-page">
      <ot-owner-page-header
        title="Town communities"
        description="Every community and member record in this town. Open any record to edit it or moderate it."
      ></ot-owner-page-header>

      <section class="community-ops-page">
        @if (loadError) {
        <ot-owner-state
          kind="error"
          [message]="loadError"
          (retry)="load()"
        ></ot-owner-state>
        } @else {
        <section class="metrics-grid" *ngIf="!loading; else loadingState">
          @for (metric of summaryMetrics; track metric.label) {
          <article class="metric-card">
            <span class="metric-value">{{ metric.value }}</span>
            <h2>{{ metric.label }}</h2>
            <p>{{ metric.detail }}</p>
          </article>
          }
        </section>

        <section class="workspace-shell" *ngIf="!loading">
          <aside class="entity-browser">
            <div class="panel-heading">
              <div>
                <h2>Entity browser</h2>
                <p>Switch between communities and member records.</p>
              </div>
            </div>

            <div class="filters">
              <input
                type="search"
                class="search-input"
                placeholder="Search communities and members"
                [(ngModel)]="searchQuery"
                (ngModelChange)="applyFilters()"
              />
              <select
                class="filter-select"
                [(ngModel)]="entityTypeFilter"
                (ngModelChange)="applyFilters()"
              >
                <option value="all">All entities</option>
                <option value="community">Communities</option>
                <option value="member">Members</option>
              </select>
            </div>

            <div class="entity-list">
              @for (entity of filteredEntities; track entity.id) {
              <button
                type="button"
                class="entity-card"
                [class.is-selected]="selectedEntity?.id === entity.id"
                (click)="selectEntity(entity)"
              >
                <div class="entity-card__header">
                  <span class="entity-type">{{ entity.entityType }}</span>
                  <span
                    class="entity-health"
                    [class.attention]="entity.health === 'attention'"
                  >
                    {{
                      entity.health === 'attention'
                        ? 'Needs attention'
                        : 'Healthy'
                    }}
                  </span>
                </div>
                <strong>{{ entity.title }}</strong>
                <p>{{ entity.subtitle }}</p>
                <small>{{ entity.detail }}</small>
                <small
                  class="pressure-copy"
                  *ngIf="pressureSummary(entity) as pressure"
                >
                  {{ pressure }}
                </small>
              </button>
              } @empty {
              <div class="empty-state">
                <p>No communities or members match the current filters.</p>
              </div>
              }
            </div>
          </aside>

          <app-ops-entity-detail
            *ngIf="selectedEntity"
            [entity]="selectedEntity"
            [related]="relatedEntities"
            (relatedSelected)="selectEntity($event)"
            (journalChanged)="applyFilters()"
            (entityChanged)="load(true)"
          ></app-ops-entity-detail>
        </section>

        <ng-template #loadingState>
          <ot-owner-state
            kind="loading"
            message="Loading communities…"
          ></ot-owner-state>
        </ng-template>
        }
      </section>
    </section>
  `,
  styles: [TOWN_OPS_STYLES],
})
export class TownCommunitiesComponent implements OnInit {
  readonly context = inject(TownContextService);
  private readonly data = inject(CommunityOpsDataService);
  private readonly journal = inject(CommunityOpsJournalService);

  loading = true;
  loadError: string | null = null;
  searchQuery = '';
  entityTypeFilter: EntityTypeFilter = 'all';
  entities: CommunityOpsEntity[] = [];
  filteredEntities: CommunityOpsEntity[] = [];
  selectedEntity: CommunityOpsEntity | null = null;
  summaryMetrics: SummaryMetric[] = [];

  ngOnInit(): void {
    this.context.load();
    this.load();
  }

  load(keepPanel = false): void {
    // A reload after an inline action keeps the list (and the open panel,
    // with its success message) on screen instead of flashing the spinner.
    this.loading = !keepPanel;
    this.loadError = null;
    this.data.load({ strict: true }).subscribe({
      next: ({ entities, metrics }) => {
        this.entities = entities.filter(
          (entity) => entity.entityType !== 'city'
        );
        this.summaryMetrics = metrics;
        if (this.selectedEntity) {
          const id = this.selectedEntity.id;
          this.selectedEntity =
            this.entities.find((entity) => entity.id === id) ?? null;
        }
        this.applyFilters();
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.loadError =
          'Communities could not be loaded. Check your connection and try again.';
      },
    });
  }

  applyFilters(): void {
    const query = this.searchQuery.trim().toLowerCase();
    this.filteredEntities = this.entities
      .filter((entity) => {
        if (
          this.entityTypeFilter !== 'all' &&
          entity.entityType !== this.entityTypeFilter
        ) {
          return false;
        }

        if (!query) {
          return true;
        }

        return [entity.title, entity.subtitle, entity.detail]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(query));
      })
      .sort((left, right) => {
        const leftPressure = this.journal.entityPressureScore(left);
        const rightPressure = this.journal.entityPressureScore(right);
        if (leftPressure !== rightPressure) {
          return rightPressure - leftPressure;
        }

        if (left.health !== right.health) {
          return left.health === 'attention' ? -1 : 1;
        }

        const leftTime = new Date(left.timestamp).getTime();
        const rightTime = new Date(right.timestamp).getTime();
        if (leftTime !== rightTime) {
          return rightTime - leftTime;
        }

        return left.title.localeCompare(right.title);
      });

    if (
      !this.selectedEntity ||
      !this.filteredEntities.some(
        (entity) => entity.id === this.selectedEntity?.id
      )
    ) {
      this.selectedEntity =
        this.filteredEntities.find(
          (entity) => entity.entityType !== 'member'
        ) ??
        this.filteredEntities[0] ??
        null;
    }
  }

  selectEntity(entity: CommunityOpsEntity): void {
    this.selectedEntity = entity;
  }

  pressureSummary(entity: CommunityOpsEntity): string {
    return this.journal.entityPressureSummary(entity);
  }

  get relatedEntities(): CommunityOpsEntity[] {
    if (!this.selectedEntity) {
      return [];
    }

    if (this.selectedEntity.entityType === 'community') {
      return this.entities
        .filter(
          (entity) =>
            entity.entityType === 'member' &&
            entity.communityId === this.selectedEntity?.id
        )
        .sort(
          (left, right) =>
            new Date(right.timestamp).getTime() -
            new Date(left.timestamp).getTime()
        );
    }

    if (this.selectedEntity.entityType === 'member') {
      return this.entities.filter(
        (entity) =>
          entity.entityType === 'community' &&
          entity.id === this.selectedEntity?.communityId
      );
    }

    return [];
  }
}
