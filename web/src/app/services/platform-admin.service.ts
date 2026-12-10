import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface MaintenanceState {
  is_active: boolean;
  is_instant: boolean;
  is_scheduled_active: boolean;
  is_upcoming: boolean;
  title: string;
  message: string;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  show_banner_before_minutes: number;
  allow_public_browsing: boolean;
  server_time?: string;
}

export interface SupportSettingsModel {
  brand_name: string;
  tagline: string;
  support_email: string;
  support_phone: string;
  whatsapp_number: string;
  office_address: string;
  office_hours: string;
  facebook_url: string;
  instagram_url: string;
  youtube_url: string;
  footer_credit: string;
}

export interface LegalSettingsModel {
  terms_title: string;
  terms_content: string;
  privacy_title: string;
  privacy_content: string;
  refund_title: string;
  refund_content: string;
  last_updated?: string | null;
}

@Injectable({ providedIn: 'root' })
export class PlatformAdminService {
  private readonly apiUrl = environment.apiUrl;
  private readonly adminUrl = `${environment.apiUrl}/admin`;

  constructor(private http: HttpClient) {}

  // ── Public Endpoints ──
  getPublicMaintenanceStatus(): Observable<{ success: boolean; data: MaintenanceState }> {
    return this.http.get<{ success: boolean; data: MaintenanceState }>(`${this.apiUrl}/system/maintenance-status`);
  }

  getPublicSupportInfo(): Observable<{ success: boolean; data: SupportSettingsModel }> {
    return this.http.get<{ success: boolean; data: SupportSettingsModel }>(`${this.apiUrl}/support-info`);
  }

  getPublicLegalContent(): Observable<{ success: boolean; data: LegalSettingsModel }> {
    return this.http.get<{ success: boolean; data: LegalSettingsModel }>(`${this.apiUrl}/legal-content`);
  }

  // ── SuperAdmin: Maintenance Mode ──
  getMaintenance(): Observable<{ success: boolean; data: MaintenanceState }> {
    return this.http.get<{ success: boolean; data: MaintenanceState }>(`${this.adminUrl}/maintenance`);
  }

  updateMaintenance(payload: Partial<MaintenanceState> & { is_enabled?: boolean }): Observable<{ success: boolean; message: string; data: MaintenanceState }> {
    return this.http.post<{ success: boolean; message: string; data: MaintenanceState }>(`${this.adminUrl}/maintenance`, payload);
  }

  toggleInstantMaintenance(isEnabled?: boolean): Observable<{ success: boolean; message: string; data: MaintenanceState }> {
    return this.http.post<{ success: boolean; message: string; data: MaintenanceState }>(
      `${this.adminUrl}/maintenance/toggle-instant`,
      isEnabled !== undefined ? { is_enabled: isEnabled } : {}
    );
  }

  // ── SuperAdmin: Support Settings & Legal CMS ──
  getSupportSettings(): Observable<{ success: boolean; data: SupportSettingsModel }> {
    return this.http.get<{ success: boolean; data: SupportSettingsModel }>(`${this.adminUrl}/support-settings`);
  }

  updateSupportSettings(payload: SupportSettingsModel): Observable<{ success: boolean; message: string; data: SupportSettingsModel }> {
    return this.http.put<{ success: boolean; message: string; data: SupportSettingsModel }>(`${this.adminUrl}/support-settings`, payload);
  }

  getLegalSettings(): Observable<{ success: boolean; data: LegalSettingsModel }> {
    return this.http.get<{ success: boolean; data: LegalSettingsModel }>(`${this.adminUrl}/legal-settings`);
  }

  updateLegalSettings(payload: LegalSettingsModel): Observable<{ success: boolean; message: string; data: LegalSettingsModel }> {
    return this.http.post<{ success: boolean; message: string; data: LegalSettingsModel }>(`${this.adminUrl}/legal-settings`, payload);
  }

  // ── SuperAdmin: Support Tickets Help Desk ──
  getAdminTickets(filters?: { status?: string; priority?: string; search?: string }): Observable<any> {
    let params = new HttpParams();
    if (filters?.status && filters.status !== 'all') params = params.set('status', filters.status);
    if (filters?.priority && filters.priority !== 'all') params = params.set('priority', filters.priority);
    if (filters?.search?.trim()) params = params.set('search', filters.search.trim());
    return this.http.get<any>(`${this.adminUrl}/tickets`, { params });
  }

  getAdminTicket(id: number): Observable<any> {
    return this.http.get<any>(`${this.adminUrl}/tickets/${id}`);
  }

  replyAdminTicket(id: number, message: string, status?: string): Observable<any> {
    return this.http.post<any>(`${this.adminUrl}/tickets/${id}/reply`, { message, status });
  }

  updateAdminTicketStatus(id: number, status: string): Observable<any> {
    return this.http.patch<any>(`${this.adminUrl}/tickets/${id}/status`, { status });
  }

  updateAdminTicketPriority(id: number, priority: string): Observable<any> {
    return this.http.patch<any>(`${this.adminUrl}/tickets/${id}/priority`, { priority });
  }

  deleteAdminTicket(id: number): Observable<any> {
    return this.http.delete<any>(`${this.adminUrl}/tickets/${id}`);
  }

  createTicket(payload: { subject: string; category: string; priority: string; message: string }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/tickets`, payload);
  }
}
