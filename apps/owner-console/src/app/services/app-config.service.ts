import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { Observable, of } from 'rxjs';
import {
  AppConfiguration,
  CreateAppConfigDto,
  PublishAppConfigDto,
  RollbackAppConfigDto,
  UpdateAppConfigDto,
} from '@optimistic-tanuki/app-config-models';

@Injectable({
  providedIn: 'root',
})
export class AppConfigService {
  private readonly API_URL = '/api/app-config';

  constructor(private http: HttpClient, private route: ActivatedRoute) {}

  get workspaceSlug(): string | null {
    return this.route.snapshot.queryParamMap.get('slug')?.trim() || null;
  }

  private get options() {
    const workspaceSlug = this.workspaceSlug;
    if (!workspaceSlug) throw new Error('Choose a workspace first.');
    return { params: { workspaceSlug } };
  }

  getConfigurations(): Observable<AppConfiguration[]> {
    return this.workspaceSlug
      ? this.http.get<AppConfiguration[]>(this.API_URL, this.options)
      : of([]);
  }

  getConfiguration(id: string): Observable<AppConfiguration> {
    return this.http.get<AppConfiguration>(
      `${this.API_URL}/${id}`,
      this.options
    );
  }

  getConfigurationByName(name: string): Observable<AppConfiguration> {
    return this.http.get<AppConfiguration>(
      `${this.API_URL}/by-name/${name}`,
      this.options
    );
  }

  getConfigurationByDomain(domain: string): Observable<AppConfiguration> {
    return this.http.get<AppConfiguration>(
      `${this.API_URL}/by-domain/${domain}`,
      this.options
    );
  }

  createConfiguration(dto: CreateAppConfigDto): Observable<AppConfiguration> {
    return this.http.post<AppConfiguration>(this.API_URL, dto, this.options);
  }

  updateConfiguration(
    id: string,
    dto: UpdateAppConfigDto
  ): Observable<AppConfiguration> {
    return this.http.put<AppConfiguration>(
      `${this.API_URL}/${id}`,
      dto,
      this.options
    );
  }

  publishConfiguration(
    id: string,
    dto: PublishAppConfigDto
  ): Observable<AppConfiguration> {
    return this.http.post<AppConfiguration>(
      `${this.API_URL}/${id}/publish`,
      dto,
      this.options
    );
  }

  rollbackConfiguration(
    id: string,
    dto: RollbackAppConfigDto
  ): Observable<AppConfiguration> {
    return this.http.post<AppConfiguration>(
      `${this.API_URL}/${id}/rollback`,
      dto,
      this.options
    );
  }

  deleteConfiguration(id: string): Observable<void> {
    return this.http.delete<void>(`${this.API_URL}/${id}`, this.options);
  }
}
