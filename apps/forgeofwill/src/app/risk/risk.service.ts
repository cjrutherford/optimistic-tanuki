import { CreateRisk, QueryRisk, Risk } from '@optimistic-tanuki/ui-models';

import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class RiskService {
  private baseUrl = '/api/project-planning/risk';
  constructor(private readonly http: HttpClient) {}

  getRisks() {
    return this.http.get<Risk[]>(`${this.baseUrl}/`);
  }

  queryRisks(query: QueryRisk) {
    return this.http.post<Risk[]>(`${this.baseUrl}/query`, query);
  }

  createRisk({ createdBy, riskOwner, ...risk }: CreateRisk) {
    return this.http.post<Risk>(`${this.baseUrl}/`, risk);
  }

  getRiskById(id: string) {
    return this.http.get<Risk>(`${this.baseUrl}/${id}`);
  }

  updateRisk(id: string, risk: Partial<Risk>) {
    return this.http.patch<Risk>(`${this.baseUrl}`, risk);
  }

  deleteRisk(id: string) {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
