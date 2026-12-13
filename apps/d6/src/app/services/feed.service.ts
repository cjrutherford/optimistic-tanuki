import { Injectable, inject } from '@angular/core';

import { Observable, combineLatest, map } from 'rxjs';
import { DailyFourEntry, DailyFourService } from './daily-four.service';
import { DailySixEntry, DailySixService } from './daily-six.service';

export interface DailyPostDto {
  id: string;
  createdAt: Date;
  profileId: string;
  public: boolean;
  prompts: { [key: string]: string };
  userAvatar?: string;
  userName?: string;
}

@Injectable({ providedIn: 'root' })
export class FeedService {
  private readonly four = inject(DailyFourService);
  private readonly six = inject(DailySixService);

  loadPosts(): Observable<DailyPostDto[]> {
    return combineLatest([this.four.getPublic(), this.six.getPublic()]).pipe(
      map(([four, six]) =>
        [...four, ...six]
          .filter((entry) => entry.public === true)
          .map((entry) => this.mapToPostDto(entry))
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
      )
    );
  }

  private mapToPostDto(entry: DailyFourEntry | DailySixEntry): DailyPostDto {
    const prompts: { [key: string]: string } = {};

    const fields = [
      'affirmation',
      'judgement',
      'nonJudgement',
      'plannedPleasurable',
      'mindfulActivity',
      'gratitude',
    ];
    for (const [key, value] of Object.entries(entry)) {
      if (fields.includes(key) && typeof value === 'string')
        prompts[key] = value;
    }
    return {
      id: entry.id,
      createdAt: entry.createdAt,
      profileId: entry.profileId,
      public: entry.public,
      prompts,
    };
  }
}
