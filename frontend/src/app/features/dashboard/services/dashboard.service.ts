import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, shareReplay } from 'rxjs/operators';
import { AuthService } from '../../../core/auth/auth.service';

export interface CardioSummary {
  sessionsThisWeek: number;
  minutesThisWeek: number;
  minutesPercentageChange: number;
}

export interface WeightsSummary {
  sessionsThisWeek: number;
  volumeThisWeekKg: number;
  volumePercentageChange: number;
}

export interface BodyWeightSummary {
  currentWeightKg: number;
  percentageChange: number;
  absoluteChangeKg: number;
  timeframeLabel: string;
}

export interface ActivitySummary {
  date: string;
  intensity: number;
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
}

export interface ExperienceSummary {
  totalXp: number;
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
}

export interface DashboardSummaryResponse {
  activeGoal?: 'CUT' | 'BULK' | 'MAINTENANCE';
  cardio: CardioSummary;
  weights: WeightsSummary;
  bodyWeight: BodyWeightSummary;
  activityCalendar: ActivitySummary[];
  streak: StreakSummary;
  experience: ExperienceSummary;
}

@Injectable({
  providedIn: 'root'
})
export class DashboardService {
  private http = inject(HttpClient);
  private authService = inject(AuthService, { optional: true });
  private apiUrl = '/api/v1/training/dashboard';

  private summaryCache$?: Observable<DashboardSummaryResponse>;
  private cacheTimestamp = 0;
  private cachedUserId: string | null = null;
  private readonly CACHE_TTL_MS = 5000;

  invalidateCache(): void {
    this.summaryCache$ = undefined;
    this.cacheTimestamp = 0;
    this.cachedUserId = null;
  }

  getSummary(): Observable<DashboardSummaryResponse> {
    const now = Date.now();
    const currentUserId = this.authService?.currentUserId ?? null;
    if (!this.summaryCache$ || this.cachedUserId !== currentUserId || (now - this.cacheTimestamp) > this.CACHE_TTL_MS) {
      this.cachedUserId = currentUserId;
      this.cacheTimestamp = now;
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const params = new HttpParams().set('tz', tz);
      this.summaryCache$ = this.http.get<DashboardSummaryResponse>(`${this.apiUrl}/summary`, { params }).pipe(
        shareReplay({ bufferSize: 1, refCount: false }),
        catchError(err => {
          this.invalidateCache();
          return throwError(() => err);
        })
      );
    }
    return this.summaryCache$;
  }
}
