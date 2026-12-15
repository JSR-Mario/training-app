import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, shareReplay, tap } from 'rxjs/operators';
import { Exercise, ExerciseTarget } from '../../../core/types/training.types';
import { AuthService } from '../../../core/auth/auth.service';

@Injectable({
  providedIn: 'root'
})
export class ExerciseService {
  private http = inject(HttpClient);
  private authService = inject(AuthService, { optional: true });
  private readonly BASE_URL = '/api/v1/training/exercises';

  private exercisesCache$?: Observable<Exercise[]>;
  private cachedUserId: string | null = null;

  invalidateCache(): void {
    this.exercisesCache$ = undefined;
    this.cachedUserId = null;
  }

  getExercises(): Observable<Exercise[]> {
    const currentUserId = this.authService?.currentUserId ?? null;
    if (!this.exercisesCache$ || this.cachedUserId !== currentUserId) {
      this.cachedUserId = currentUserId;
      this.exercisesCache$ = this.http.get<Exercise[]>(this.BASE_URL).pipe(
        shareReplay({ bufferSize: 1, refCount: false }),
        catchError(err => {
          this.invalidateCache();
          return throwError(() => err);
        })
      );
    }
    return this.exercisesCache$;
  }

  getExercise(id: string): Observable<Exercise> {
    return this.http.get<Exercise>(`${this.BASE_URL}/${id}`);
  }

  /** Returns up to 3 exercises matching the query for autocomplete. */
  searchExercises(query: string): Observable<Exercise[]> {
    return this.http.get<Exercise[]>(`${this.BASE_URL}/search`, {
      params: { q: query }
    });
  }

  createExercise(data: { name: string; equipmentBrand?: string; unilateral: boolean; isPublic: boolean; spinalLoading?: boolean; isBodyweight?: boolean; type?: 'STRENGTH' | 'CARDIO' }): Observable<Exercise> {
    return this.http.post<Exercise>(this.BASE_URL, data).pipe(
      tap(() => this.invalidateCache())
    );
  }

  updateExercise(id: string, data: { name: string; equipmentBrand?: string; unilateral: boolean; isPublic: boolean; spinalLoading?: boolean; isBodyweight?: boolean; type?: 'STRENGTH' | 'CARDIO' }): Observable<Exercise> {
    return this.http.put<Exercise>(`${this.BASE_URL}/${id}`, data).pipe(
      tap(() => this.invalidateCache())
    );
  }

  deleteExercise(id: string): Observable<void> {
    return this.http.delete<void>(`${this.BASE_URL}/${id}`).pipe(
      tap(() => this.invalidateCache())
    );
  }

  getExerciseTargets(exerciseId: string): Observable<ExerciseTarget[]> {
    return this.http.get<ExerciseTarget[]>(`${this.BASE_URL}/${exerciseId}/targets`);
  }

  addTarget(exerciseId: string, target: { bodyPart: string; targetValue: number }): Observable<ExerciseTarget> {
    return this.http.post<ExerciseTarget>(`${this.BASE_URL}/${exerciseId}/targets`, target).pipe(
      tap(() => this.invalidateCache())
    );
  }

  updateTarget(targetId: string, target: { bodyPart: string; targetValue: number }): Observable<ExerciseTarget> {
    return this.http.put<ExerciseTarget>(`/api/v1/training/exercise-targets/${targetId}`, target).pipe(
      tap(() => this.invalidateCache())
    );
  }

  deleteTarget(exerciseId: string, targetId: string): Observable<void> {
    return this.http.delete<void>(`/api/v1/training/exercise-targets/${targetId}`).pipe(
      tap(() => this.invalidateCache())
    );
  }

  getExerciseHistory(exerciseId: string): Observable<import('../../../core/types/training.types').ExerciseHistoryResponse[]> {
    return this.http.get<import('../../../core/types/training.types').ExerciseHistoryResponse[]>(`${this.BASE_URL}/${exerciseId}/history`);
  }
}
