import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API_BASE_URL } from '@optimistic-tanuki/ui-models';
import { Observable, map, of, switchMap } from 'rxjs';
import {
  Appointment,
  Availability,
  AvailabilityOverride,
  CreateAvailabilityDto,
  CreateAvailabilityOverrideDto,
  Invoice,
  UpdateAvailabilityDto,
  UpdateAvailabilityOverrideDto,
} from '@optimistic-tanuki/ui-models';
import { BusinessSiteConfig } from './business-site.config';
import { BusinessAuthService } from './business-auth.service';
import {
  AcceptedBusinessClient,
  BusinessAssetLibraryItem,
  BusinessBusyWindow,
  BusinessBlogPost,
  BusinessClientBookingStatus,
  BusinessContactLeadSubmission,
  BusinessFeatureCatalog,
  BusinessLeadIntake,
  BusinessLeadIntakeRecord,
  BusinessOwnedWorkspace,
  BusinessOffer,
  BusinessOwnerWorkflowRecord,
  BusinessStoreProduct,
  CreateBusinessBookingRequest,
  CreateProgressCheckIn,
  CreateRoutineAssignment,
  ProgressCheckIn,
  PublicBusinessSiteSummary,
  RoutineAssignment,
  SiteConfigResponse,
} from './business-api.models';

export * from './business-api.models';

@Injectable({
  providedIn: 'root',
})
export class BusinessApiService {
  private readonly document = inject(DOCUMENT);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(BusinessAuthService);
  private readonly apiBaseUrl =
    inject(API_BASE_URL, { optional: true }) ?? '/api';
  private readonly baseUrl = `${this.apiBaseUrl}/business`;

  getOffers(siteSlug?: string | null): Observable<BusinessOffer[]> {
    return this.http.get<BusinessOffer[]>(`${this.baseUrl}/offers`, {
      params: siteSlug ? { slug: siteSlug } : undefined,
    });
  }

  getStoreProducts(
    catalogId?: string | null
  ): Observable<BusinessStoreProduct[]> {
    return this.http.get<BusinessStoreProduct[]>(
      `${this.apiBaseUrl}/store/products`,
      {
        params: catalogId ? { catalogId } : undefined,
      }
    );
  }

  listStoreCatalogs(
    workspaceSlug: string
  ): Observable<BusinessFeatureCatalog[]> {
    return this.http.get<BusinessFeatureCatalog[]>(
      `${this.apiBaseUrl}/store/catalogs/mine`,
      {
        params: { workspaceSlug },
        headers: this.authHeaders(),
      }
    );
  }

  listBlogCatalogs(
    workspaceSlug: string
  ): Observable<BusinessFeatureCatalog[]> {
    return this.http.get<BusinessFeatureCatalog[]>(
      `${this.apiBaseUrl}/blog/catalogs/mine`,
      {
        params: { workspaceSlug },
        headers: this.authHeaders(),
      }
    );
  }

  getBlogPosts(catalogId: string): Observable<BusinessBlogPost[]> {
    return this.http
      .get<Array<{ id: string; title: string; content: string }>>(
        `${this.apiBaseUrl}/blog/catalogs/${encodeURIComponent(
          catalogId
        )}/posts`
      )
      .pipe(
        map((posts) =>
          posts.map((post) => {
            // Extract text from inert markup. Never attach author HTML to the page.
            const template = this.document.createElement('template');
            template.innerHTML = post.content;
            template.content
              .querySelectorAll('script, style')
              .forEach((node) => node.remove());
            return {
              id: post.id,
              name: post.title,
              description: template.content.textContent?.trim() ?? '',
            };
          })
        )
      );
  }

  getOwnerProducts(
    ownerId: string,
    workspaceSlug?: string | null
  ): Observable<BusinessStoreProduct[]> {
    if (!workspaceSlug) {
      return this.getSiteConfig().pipe(
        switchMap(({ config }) => {
          const slug = config?.site?.slug;
          return slug ? this.getOwnerProducts(ownerId, slug) : of([]);
        })
      );
    }
    return this.http.get<BusinessStoreProduct[]>(
      `${this.apiBaseUrl}/store/products/owner/${ownerId}`,
      { params: { workspaceSlug }, headers: this.authHeaders() }
    );
  }

  getSiteConfig(): Observable<SiteConfigResponse> {
    return this.getSiteConfigForSlug();
  }

  provisionBusinessSite(): Observable<unknown> {
    return this.http.post(
      `${this.apiBaseUrl}/workspaces/business-sites/provision`,
      {},
      { headers: this.authHeaders() }
    );
  }

  getSiteConfigForSlug(
    siteSlug?: string | null
  ): Observable<SiteConfigResponse> {
    return this.http.get<SiteConfigResponse>(`${this.baseUrl}/site-config`, {
      params: siteSlug ? { slug: siteSlug } : undefined,
      headers: this.authHeaders(),
    });
  }

  listPublishedSites(): Observable<PublicBusinessSiteSummary[]> {
    return this.http.get<PublicBusinessSiteSummary[]>(`${this.baseUrl}/sites`);
  }

  listOwnedBusinessWorkspaces(): Observable<BusinessOwnedWorkspace[]> {
    return this.http.get<BusinessOwnedWorkspace[]>(
      `${this.apiBaseUrl}/workspaces`,
      {
        headers: this.authHeaders(),
      }
    );
  }

  updateSiteConfig(
    configId: string | null,
    config: BusinessSiteConfig,
    siteSlug?: string | null
  ): Observable<unknown> {
    return this.http.put(
      `${this.baseUrl}/site-config`,
      { configId, config },
      {
        headers: this.authHeaders(),
        params: siteSlug ? { slug: siteSlug } : undefined,
      }
    );
  }

  private authHeaders(): Record<string, string> {
    return {
      ...this.auth.getAuthHeaders(),
      'X-ot-appscope': 'business-site',
    };
  }

  private clientAuthHeaders(): Record<string, string> {
    return this.auth.getClientAuthHeaders();
  }

  getAvailabilities(siteSlug?: string | null): Observable<Availability[]> {
    return this.http.get<Availability[]>(`${this.baseUrl}/availabilities`, {
      params: siteSlug ? { slug: siteSlug } : undefined,
    });
  }

  getAvailabilityOverrides(
    siteSlug?: string | null
  ): Observable<AvailabilityOverride[]> {
    return this.http.get<AvailabilityOverride[]>(
      `${this.baseUrl}/availability-overrides`,
      {
        params: siteSlug ? { slug: siteSlug } : undefined,
      }
    );
  }

  getBusyWindows(siteSlug?: string | null): Observable<BusinessBusyWindow[]> {
    return this.http.get<BusinessBusyWindow[]>(`${this.baseUrl}/busy-windows`, {
      params: siteSlug ? { slug: siteSlug } : undefined,
    });
  }

  createBooking(
    payload: CreateBusinessBookingRequest
  ): Observable<Appointment> {
    return this.http.post<Appointment>(`${this.baseUrl}/bookings`, payload);
  }

  createLeadIntake(
    payload: BusinessLeadIntake
  ): Observable<BusinessLeadIntakeRecord> {
    return this.http.post<BusinessLeadIntakeRecord>(
      `${this.baseUrl}/leads`,
      payload,
      {
        headers: this.clientAuthHeaders(),
      }
    );
  }

  submitContactLead(
    payload: BusinessContactLeadSubmission,
    siteSlug: string
  ): Observable<{ message: string; leadId: string }> {
    return this.createLeadIntake({
      siteSlug,
      name: payload.name,
      email: payload.email,
      phone: payload.phone,
      goal: payload.subject?.trim() || 'General inquiry',
      context: [payload.company, payload.message, payload.sourcePage]
        .filter(Boolean)
        .join('\n'),
    }).pipe(
      map((lead) => {
        if (!lead?.id) throw new Error('Missing contact receipt');
        return { message: 'Contact received', leadId: lead.id };
      })
    );
  }

  getClientBookings(siteSlug?: string | null): Observable<Appointment[]> {
    return this.http.get<Appointment[]>(`${this.baseUrl}/bookings`, {
      headers: this.clientAuthHeaders(),
      params: siteSlug ? { slug: siteSlug } : undefined,
    });
  }

  getClientBookingStatus(
    siteSlug?: string | null
  ): Observable<BusinessClientBookingStatus> {
    return this.http.get<BusinessClientBookingStatus>(
      `${this.baseUrl}/client-status`,
      {
        headers: this.clientAuthHeaders(),
        params: siteSlug ? { slug: siteSlug } : undefined,
      }
    );
  }

  getOwnerWorkflow(
    siteSlug?: string | null
  ): Observable<BusinessOwnerWorkflowRecord[]> {
    return this.http.get<BusinessOwnerWorkflowRecord[]>(
      `${this.baseUrl}/owner/workflow`,
      {
        headers: this.authHeaders(),
        params: siteSlug ? { slug: siteSlug } : undefined,
      }
    );
  }

  getOwnerBookings(): Observable<Appointment[]> {
    return this.http.get<Appointment[]>(`${this.baseUrl}/owner/bookings`);
  }

  getOwnerProspects(): Observable<BusinessLeadIntakeRecord[]> {
    return this.http.get<BusinessLeadIntakeRecord[]>(
      `${this.baseUrl}/owner/leads`
    );
  }

  markProspectContacted(id: string): Observable<BusinessLeadIntakeRecord> {
    return this.http.put<BusinessLeadIntakeRecord>(
      `${this.baseUrl}/owner/leads/${id}/contacted`,
      {}
    );
  }

  approveProspect(id: string): Observable<BusinessLeadIntakeRecord> {
    return this.http.put<BusinessLeadIntakeRecord>(
      `${this.baseUrl}/owner/leads/${id}/approve`,
      {}
    );
  }

  rejectProspect(id: string): Observable<BusinessLeadIntakeRecord> {
    return this.http.put<BusinessLeadIntakeRecord>(
      `${this.baseUrl}/owner/leads/${id}/reject`,
      {}
    );
  }

  getAcceptedClients(): Observable<AcceptedBusinessClient[]> {
    return this.http.get<AcceptedBusinessClient[]>(
      `${this.baseUrl}/owner/accepted-clients`
    );
  }

  getOwnerAvailabilities(): Observable<Availability[]> {
    return this.http.get<Availability[]>(
      `${this.baseUrl}/owner/availabilities`
    );
  }

  createOwnerAvailability(
    payload: CreateAvailabilityDto
  ): Observable<Availability> {
    return this.http.post<Availability>(
      `${this.baseUrl}/owner/availabilities`,
      payload
    );
  }

  updateOwnerAvailability(
    id: string,
    payload: UpdateAvailabilityDto
  ): Observable<Availability> {
    return this.http.put<Availability>(
      `${this.baseUrl}/owner/availabilities/${id}`,
      payload
    );
  }

  removeOwnerAvailability(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/owner/availabilities/${id}`);
  }

  getOwnerAvailabilityOverrides(): Observable<AvailabilityOverride[]> {
    return this.http.get<AvailabilityOverride[]>(
      `${this.baseUrl}/owner/availability-overrides`
    );
  }

  createOwnerAvailabilityOverride(
    payload: CreateAvailabilityOverrideDto
  ): Observable<AvailabilityOverride> {
    return this.http.post<AvailabilityOverride>(
      `${this.baseUrl}/owner/availability-overrides`,
      payload
    );
  }

  updateOwnerAvailabilityOverride(
    id: string,
    payload: UpdateAvailabilityOverrideDto
  ): Observable<AvailabilityOverride> {
    return this.http.put<AvailabilityOverride>(
      `${this.baseUrl}/owner/availability-overrides/${id}`,
      payload
    );
  }

  removeOwnerAvailabilityOverride(id: string): Observable<void> {
    return this.http.delete<void>(
      `${this.baseUrl}/owner/availability-overrides/${id}`
    );
  }

  approveBooking(id: string, hourlyRate = 120): Observable<Appointment> {
    return this.http.put<Appointment>(
      `${this.baseUrl}/owner/bookings/${id}/approve`,
      { hourlyRate, notes: 'Approved in the workspace.' }
    );
  }

  completeBooking(id: string): Observable<Appointment> {
    return this.http.put<Appointment>(
      `${this.baseUrl}/owner/bookings/${id}/complete`,
      {}
    );
  }

  generateInvoice(id: string): Observable<Invoice> {
    return this.http.post<Invoice>(
      `${this.baseUrl}/owner/bookings/${id}/invoice`,
      {}
    );
  }

  getClientRoutines(
    clientId: string,
    siteSlug?: string | null
  ): Observable<RoutineAssignment[]> {
    return this.http.get<RoutineAssignment[]>(
      `${this.baseUrl}/client/routines`,
      { params: siteSlug ? { clientId, slug: siteSlug } : { clientId } }
    );
  }

  completeClientRoutine(
    id: string,
    siteSlug?: string | null
  ): Observable<RoutineAssignment> {
    return this.http.post<RoutineAssignment>(
      `${this.baseUrl}/client/routines/${id}/complete`,
      {},
      {
        headers: this.clientAuthHeaders(),
        params: siteSlug ? { slug: siteSlug } : undefined,
      }
    );
  }

  getAllRoutines(): Observable<RoutineAssignment[]> {
    return this.http.get<RoutineAssignment[]>(`${this.baseUrl}/owner/routines`);
  }

  assignRoutine(
    payload: CreateRoutineAssignment
  ): Observable<RoutineAssignment> {
    return this.http.post<RoutineAssignment>(
      `${this.baseUrl}/owner/routines`,
      payload
    );
  }

  getClientCheckIns(
    clientId: string,
    siteSlug?: string | null
  ): Observable<ProgressCheckIn[]> {
    return this.http.get<ProgressCheckIn[]>(
      `${this.baseUrl}/client/check-ins`,
      { params: siteSlug ? { clientId, slug: siteSlug } : { clientId } }
    );
  }

  getAllCheckIns(): Observable<ProgressCheckIn[]> {
    return this.http.get<ProgressCheckIn[]>(`${this.baseUrl}/owner/check-ins`);
  }

  submitCheckIn(
    payload: CreateProgressCheckIn & { siteSlug?: string }
  ): Observable<ProgressCheckIn> {
    return this.http.post<ProgressCheckIn>(
      `${this.baseUrl}/client/check-ins`,
      payload
    );
  }

  getClientInvoices(siteSlug?: string | null): Observable<Invoice[]> {
    return this.http.get<Invoice[]>(`${this.baseUrl}/client/invoices`, {
      headers: this.clientAuthHeaders(),
      params: siteSlug ? { slug: siteSlug } : undefined,
    });
  }

  payClientInvoice(id: string, siteSlug?: string | null): Observable<Invoice> {
    return this.http.post<Invoice>(
      `${this.baseUrl}/client/invoices/${id}/pay`,
      {},
      {
        headers: this.clientAuthHeaders(),
        params: siteSlug ? { slug: siteSlug } : undefined,
      }
    );
  }

  listAssets(
    profileId: string,
    type = 'image'
  ): Observable<BusinessAssetLibraryItem[]> {
    return this.http.get<BusinessAssetLibraryItem[]>(`/api/asset`, {
      headers: this.authHeaders(),
      params: { profileId, type },
    });
  }
}
