import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap, catchError, finalize, shareReplay } from 'rxjs/operators';
import { Observable, of, throwError } from 'rxjs';

export interface AuthResponse {
  accessToken: string;
}

export interface UserResponse {
  id: string;
  username: string;
  email: string;
  createdAt: string;
  role: string;
  themeMode?: string;
  themePos?: string;
  themeNeg?: string;
}

export interface ThemePreferences {
  themeMode?: string;
  themePos?: string;
  themeNeg?: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  // Store token purely in memory (in a signal for reactivity)
  private accessTokenSignal = signal<string | null>(null);
  private refreshInFlight$: Observable<AuthResponse> | null = null;

  private decodedPayload = computed<Record<string, unknown> | null>(() => {
    const token = this.accessTokenSignal();
    if (!token) return null;
    try {
      const parts = token.split('.');
      if (parts.length < 2) return null;
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload) as Record<string, unknown>;
    } catch {
      return null;
    }
  });

  get accessToken() {
    return this.accessTokenSignal();
  }

  get isAuthenticated() {
    return this.accessTokenSignal() !== null;
  }

  get isAdmin(): boolean {
    return this.decodedPayload()?.['role'] === 'ROLE_ADMIN';
  }

  get currentUserId(): string | null {
    const payload = this.decodedPayload();
    if (!payload) return null;
    const sub = payload['sub'] ?? payload['userId'];
    return typeof sub === 'string' ? sub : null;
  }

  get username(): string {
    const payload = this.decodedPayload();
    const name = payload?.['username'];
    return typeof name === 'string' && name.length > 0 ? name : 'User';
  }

  get isDemoUser(): boolean {
    return this.username.toLowerCase().trim() === 'demo';
  }

  login(credentials: Record<string, string>): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/v1/auth/login', credentials).pipe(
      tap(response => {
        this.accessTokenSignal.set(response.accessToken);
      })
    );
  }

  /**
   * Attempts to restore an existing session on app startup without triggering
   * logout or redirecting away from public deep links (/verify-email, /reset-password, /auth/register).
   */
  tryRestoreSession(): Observable<AuthResponse | null> {
    return this.http.post<AuthResponse>('/api/v1/auth/refresh', {}).pipe(
      tap(response => {
        this.accessTokenSignal.set(response.accessToken);
      }),
      catchError(() => {
        this.accessTokenSignal.set(null);
        return of(null);
      })
    );
  }

  /**
   * Refreshes the access token using the HttpOnly refresh cookie.
   * Deduplicates concurrent 401 refresh calls via shareReplay(1) and always
   * clears in-flight state in finalize() to prevent deadlocks.
   */
  refreshToken(): Observable<AuthResponse> {
    if (!this.refreshInFlight$) {
      this.refreshInFlight$ = this.http.post<AuthResponse>('/api/v1/auth/refresh', {}).pipe(
        tap(response => {
          this.accessTokenSignal.set(response.accessToken);
        }),
        catchError(error => {
          this.logout();
          return throwError(() => error);
        }),
        finalize(() => {
          this.refreshInFlight$ = null;
        }),
        shareReplay(1)
      );
    }
    return this.refreshInFlight$;
  }

  logout(): void {
    this.accessTokenSignal.set(null);
    this.http.post('/api/v1/auth/logout', {}).subscribe({
      next: () => this.router.navigate(['/auth/login']),
      error: () => this.router.navigate(['/auth/login'])
    });
  }

  register(data: Record<string, string>): Observable<UserResponse> {
    return this.http.post<UserResponse>('/api/v1/auth/register', data);
  }

  verifyEmail(token: string): Observable<void> {
    const params = new HttpParams().set('token', token);
    return this.http.get<void>('/api/v1/auth/verify-email', { params });
  }

  resendVerification(email: string): Observable<void> {
    return this.http.post<void>('/api/v1/auth/resend-verification', { email });
  }

  forgotPassword(email: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>('/api/v1/auth/forgot-password', { email });
  }

  resetPassword(token: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>('/api/v1/auth/reset-password', { token, newPassword }).pipe(
      tap(() => {
        this.accessTokenSignal.set(null);
      })
    );
  }

  loginAsDemo(): Observable<AuthResponse> {
    return this.login({ username: 'demo', password: 'demo' });
  }

  getMe(): Observable<UserResponse> {
    return this.http.get<UserResponse>('/api/v1/auth/me');
  }

  updatePreferences(prefs: ThemePreferences): Observable<UserResponse> {
    return this.http.patch<UserResponse>('/api/v1/auth/me/preferences', prefs);
  }
}
