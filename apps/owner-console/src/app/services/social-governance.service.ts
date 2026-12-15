import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { TownContextService } from './town-context.service';
import { Observable, of, throwError } from 'rxjs';

export interface ModerationReport {
  id: string;
  reporterId: string;
  contentType: string;
  contentId: string;
  reason: string;
  description?: string;
  status: 'pending' | 'reviewed' | 'actioned' | 'dismissed';
  adminNotes?: string;
  createdAt: Date;
}

export interface ModerateSocialContentDto {
  reportId: string;
  contentType: 'post' | 'comment';
  contentId: string;
  moderationStatus: 'visible' | 'hidden';
  adminNotes?: string;
}

@Injectable({
  providedIn: 'root',
})
export class SocialGovernanceService {
  private readonly API_URL = '/api/privacy/admin/reports';
  private readonly MODERATION_URL = '/api/privacy/admin/moderation';

  constructor(private http: HttpClient, private towns: TownContextService) {}
  get selectedCommunity() {
    return this.towns.selectedId();
  }

  getReports(
    communityId = this.selectedCommunity
  ): Observable<ModerationReport[]> {
    return communityId
      ? this.http.get<ModerationReport[]>(this.API_URL, {
          params: { communityId },
        })
      : of([]);
  }

  getLocalHubOperatorReports(): Observable<ModerationReport[]> {
    return this.getOperatorReports('local-hub');
  }

  getClientInterfaceOperatorReports(): Observable<ModerationReport[]> {
    return this.getOperatorReports('client-interface');
  }

  private getOperatorReports(appScope: string): Observable<ModerationReport[]> {
    return this.http.get<ModerationReport[]>('/api/privacy/operator/reports', {
      params: { reviewScope: appScope },
    });
  }

  updateLocalHubOperatorReport(
    id: string,
    dto: { status: ModerationReport['status']; adminNotes?: string }
  ): Observable<ModerationReport> {
    return this.updateOperatorReport('local-hub', id, dto);
  }

  updateClientInterfaceOperatorReport(
    id: string,
    dto: { status: ModerationReport['status']; adminNotes?: string }
  ): Observable<ModerationReport> {
    return this.updateOperatorReport('client-interface', id, dto);
  }

  private updateOperatorReport(
    appScope: string,
    id: string,
    dto: { status: ModerationReport['status']; adminNotes?: string }
  ): Observable<ModerationReport> {
    return this.http.put<ModerationReport>(
      `/api/privacy/operator/reports/${id}`,
      dto,
      { params: { reviewScope: appScope } }
    );
  }

  updateReport(
    id: string,
    dto: {
      status: 'pending' | 'reviewed' | 'actioned' | 'dismissed';
      adminNotes?: string;
    },
    communityId: string | null
  ): Observable<ModerationReport> {
    if (!communityId)
      return throwError(() => new Error('Choose a community first.'));
    return this.http.put<ModerationReport>(`${this.API_URL}/${id}`, dto, {
      params: { communityId },
    });
  }

  moderateContent(
    dto: ModerateSocialContentDto,
    communityId: string | null
  ): Observable<{ success: boolean }> {
    if (!communityId)
      return throwError(() => new Error('Choose a community first.'));
    return this.http.put<{ success: boolean }>(this.MODERATION_URL, dto, {
      params: { communityId },
    });
  }
}
