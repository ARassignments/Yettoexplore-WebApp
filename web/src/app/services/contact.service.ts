import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface ContactSubmitPayload {
  title?: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  country: string;
  subject?: string;
  message: string;
  newsletter_opt_in?: boolean;
  website?: string;
}

export interface ContactMessageItem {
  id: number;
  title?: string | null;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string | null;
  country?: string | null;
  subject?: string | null;
  message: string;
  newsletter_opt_in: boolean;
  status: 'new' | 'read' | 'replied' | 'archived';
  admin_notes?: string | null;
  replied_at?: string | null;
  created_at: string;
}

@Injectable({
  providedIn: 'root',
})
export class ContactService {
  private readonly apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  submitContact(
    payload: ContactSubmitPayload
  ): Observable<{ success: boolean; message: string; data: { id: number; reference: string; created_at: string } }> {
    return this.http.post<{ success: boolean; message: string; data: { id: number; reference: string; created_at: string } }>(
      `${this.apiUrl}/contact`,
      payload
    );
  }

  getMessages(filters?: { status?: string; search?: string }): Observable<{
    success: boolean;
    data: ContactMessageItem[];
    meta: { total: number; new_count: number };
  }> {
    let params = new HttpParams();
    if (filters?.status && filters.status !== 'all') params = params.set('status', filters.status);
    if (filters?.search) params = params.set('search', filters.search);

    return this.http.get<{
      success: boolean;
      data: ContactMessageItem[];
      meta: { total: number; new_count: number };
    }>(`${this.apiUrl}/contact-messages`, { params });
  }

  updateMessage(
    id: number,
    payload: { status?: 'new' | 'read' | 'replied' | 'archived'; admin_notes?: string }
  ): Observable<{ success: boolean; message: string; data: ContactMessageItem }> {
    return this.http.patch<{ success: boolean; message: string; data: ContactMessageItem }>(
      `${this.apiUrl}/contact-messages/${id}`,
      payload
    );
  }

  deleteMessage(id: number): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.apiUrl}/contact-messages/${id}`);
  }
}
