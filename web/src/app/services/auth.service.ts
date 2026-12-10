import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { User, AuthResponse } from '../core/models/user.model';
import { ApiResponse } from '../core/models/api-response.model';
import { AdminService } from './admin.service';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiUrl = `${environment.apiUrl}/auth`;

  currentUser = signal<User | null>(this.getStoredUser());
  token = signal<string | null>(this.getStoredToken());
  isAuthenticated = computed(() => !!this.token());
  isSuperAdmin = computed(() => this.currentUser()?.role === 'super_admin');
  isAgencyOwner = computed(() => this.currentUser()?.role === 'agency_owner');
  isAgencyUser = computed(() => this.currentUser()?.role === 'agency_owner');

  constructor(
    private http: HttpClient,
    private router: Router,
    private adminService: AdminService
  ) {}

  /**
   * Standard email/password login for Super Admin & Agency Owner.
   */
  login(credentials: { email: string; password: string }): Observable<ApiResponse<AuthResponse>> {
    return this.http.post<ApiResponse<AuthResponse>>(`${this.apiUrl}/login`, credentials).pipe(
      tap(res => {
        const authData = res.data || ((res as any).token ? (res as any) : null);
        if (authData?.token && authData?.user) {
          this.setSession(authData.token, authData.user);
        }
      })
    );
  }

  /**
   * Google OAuth sign-in using a real Google ID token (existing Super Admin / Agency Owner accounts only).
   */
  loginWithGoogle(idToken?: string): Observable<ApiResponse<AuthResponse>> {
    if (!idToken) {
      return throwError(() => ({
        error: {
          message: 'Google Sign-In requires a configured Google OAuth Client ID. Please sign in with email and password.',
        },
      }));
    }

    return this.http.post<ApiResponse<AuthResponse>>(`${this.apiUrl}/google`, { id_token: idToken }).pipe(
      tap(res => {
        const authData = res.data || ((res as any).token ? (res as any) : null);
        if (authData?.token && authData?.user) {
          this.setSession(authData.token, authData.user);
        }
      })
    );
  }

  forgotPassword(email: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/forgot-password`, { email });
  }

  resetPassword(payload: {
    email: string;
    code: string;
    password: string;
    password_confirmation: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/reset-password`, payload);
  }

  logout(): Observable<any> {
    const hadToken = !!this.token();
    if (!hadToken) {
      this.clearSession();
      return of({ success: true });
    }
    return this.http.post(`${this.apiUrl}/logout`, {}).pipe(
      catchError(() => of({ success: true })),
      tap(() => this.clearSession())
    );
  }

  getProfile(): Observable<ApiResponse<User>> {
    return this.http.get<any>(`${this.apiUrl}/me`).pipe(
      tap((res: any) => {
        const user: User | undefined = res?.data || res?.user;
        if (user) {
          this.currentUser.set(user);
          if (typeof window !== 'undefined') {
            localStorage.setItem('yte_user', JSON.stringify(user));
          }
        }
      })
    );
  }

  updateProfile(payload: FormData | Record<string, any>): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/profile`, payload).pipe(
      tap((res: any) => {
        const user: User | undefined = res?.data || res?.user;
        if (user) {
          this.currentUser.set(user);
          if (typeof window !== 'undefined') {
            localStorage.setItem('yte_user', JSON.stringify(user));
          }
        }
      })
    );
  }

  changePassword(payload: {
    current_password: string;
    new_password: string;
    new_password_confirmation: string;
  }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/change-password`, payload);
  }

  setSession(token: string, user: User): void {
    this.adminService.clearCache();
    this.token.set(token);
    this.currentUser.set(user);
    if (typeof window !== 'undefined') {
      localStorage.setItem('yte_auth_token', token);
      localStorage.setItem('yte_user', JSON.stringify(user));
    }
  }

  clearSession(): void {
    this.adminService.clearCache();
    this.token.set(null);
    this.currentUser.set(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('yte_auth_token');
      localStorage.removeItem('yte_user');
      localStorage.removeItem('yte_booking_draft');
    }
    this.router.navigate(['/auth']);
  }

  private getStoredToken(): string | null {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('yte_auth_token');
    }
    return null;
  }

  private getStoredUser(): User | null {
    if (typeof window !== 'undefined') {
      try {
        const u = localStorage.getItem('yte_user');
        return u ? JSON.parse(u) : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}
