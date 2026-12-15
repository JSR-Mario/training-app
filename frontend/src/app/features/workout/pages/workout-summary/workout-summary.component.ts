import { Component, OnInit, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { WorkoutService } from '../../services/workout.service';
import { ProgramService } from '../../../programs/services/program.service';
import { 
  WorkoutSessionResponse, 
  WorkoutSetResponse,
  DayExercise 
} from '../../../../core/types/training.types';
import { DayVolumeEntry } from '../../../../core/types/analytics.types';
import { AnalyticsService } from '../../../analytics/services/analytics.service';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration } from 'chart.js';

@Component({
  standalone: true,
  selector: 'app-workout-summary',
  imports: [CommonModule, RouterModule, BaseChartDirective],
    template: `
    <div class="max-w-2xl mx-auto space-y-6 pt-8 pb-24 text-center">
    
      @if (isLoading()) {
        <div class="py-12">
          <div class="animate-pulse flex flex-col items-center">
            <div class="h-8 w-8 bg-accent-pos rounded-full mb-4"></div>
            <p class="text-gray-500 dark:text-gray-400">Loading summary...</p>
          </div>
        </div>
      }
    
      @if (!isLoading() && session()) {
        <div class="space-y-8 animate-fade-in-up">
          <!-- Celebration Header -->
          <div class="flex flex-col items-center">
            <div class="mb-5 flex items-center justify-center w-20 h-20 bg-accent-pos/10 rounded-full border border-accent-pos/20 shadow-sm">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-10 w-10 text-accent-pos" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
              </svg>
            </div>
            <h1 class="text-4xl font-extrabold text-black dark:text-white text-center tracking-tight">
              Workout Complete
            </h1>
            <p class="text-gray-500 dark:text-gray-400 mt-2 text-lg text-center">Great job crushing your <span class="text-gray-800 dark:text-gray-200 font-semibold">{{ session()?.dayTemplateName }}</span> workout.</p>
          </div>
          <!-- Stats Grid -->
          <div class="grid grid-cols-2 md:grid-cols-3 gap-4">
            <div class="solid-card p-6 rounded-2xl border border-gray-300 dark:border-gray-700">
              <p class="text-gray-500 dark:text-gray-400 text-sm font-medium mb-1">Total Volume</p>
              <p class="text-3xl font-bold text-black dark:text-white">{{ totalVolumeKg() | number:'1.0-1' }} <span class="text-gray-500 text-lg">kg</span></p>
            </div>
            <div class="solid-card p-6 rounded-2xl border border-gray-300 dark:border-gray-700">
              <p class="text-gray-500 dark:text-gray-400 text-sm font-medium mb-1">Sets Completed</p>
              <p class="text-3xl font-bold text-black dark:text-white">{{ loggedSets().length }}</p>
            </div>
            @if (getFormattedSessionDuration()) {
              <div class="solid-card p-6 rounded-2xl border border-gray-300 dark:border-gray-700 col-span-2 md:col-span-1">
                <p class="text-gray-500 dark:text-gray-400 text-sm font-medium mb-1">Duration</p>
                <p class="text-3xl font-bold text-black dark:text-white">{{ getFormattedSessionDuration() }}</p>
              </div>
            }
          </div>
          
          <!-- Chart -->
          @if (chartData) {
            <div class="solid-card p-6 border border-gray-300 dark:border-gray-700">
              <h2 class="text-xl font-bold text-black dark:text-white mb-4 text-left">Volume History</h2>
              <div class="h-64 relative">
                <canvas baseChart 
                  [data]="chartData" 
                  [options]="chartOptions" 
                  [type]="'bar'">
                </canvas>
              </div>
            </div>
          }

          <!-- Details -->
          <div class="solid-card p-6 text-left space-y-4 border border-gray-300 dark:border-gray-700">
            <h2 class="text-xl font-bold text-black dark:text-white border-b border-gray-300 dark:border-gray-700 pb-2">Summary</h2>
            @for (ex of exercises(); track ex.id) {
              <div class="flex justify-between items-center py-2 border-b border-gray-200 dark:border-gray-800 last:border-0">
                <div>
                  <p class="text-gray-800 dark:text-gray-200 font-medium inline-flex items-center gap-1.5 flex-wrap">
                    @if (ex.isPublic) {
                      <svg class="w-3.5 h-3.5 text-purple-500 dark:text-purple-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    }
                    <span>{{ ex.exerciseName || 'Exercise ' + ex.exerciseId }}</span>
                    @if (ex.equipmentBrand) {
                      <span class="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-300 dark:border-gray-700 font-sans font-normal">
                        {{ ex.equipmentBrand }}
                      </span>
                    }
                    @if (ex.unilateral) {
                      <span class="px-1.5 py-0.5 text-[9px] font-bold bg-amber-500/20 text-amber-500 dark:text-amber-400 rounded-md border border-amber-500/30 shrink-0">UNI</span>
                    }
                    @if (hasPrForExercise(ex.id)) {
                      <span class="ml-2 text-[10px] uppercase font-bold text-accent-pos bg-accent-pos/10 px-1.5 py-0.5 rounded border border-accent-pos/20">PR!</span>
                    }
                  </p>
                  <p class="text-gray-500 text-sm">{{ getSetsForExercise(ex.id).length }} sets completed</p>
                </div>
                <div class="text-right">
                  <p class="text-accent-pos font-bold">{{ getVolumeForExercise(ex.id) | number:'1.0-1' }} kg</p>
                </div>
              </div>
            }
          </div>
          <!-- Actions -->
          <div class="pt-4">
            <a
              routerLink="/workout"
              class="inline-block px-8 py-3 bg-gray-200 dark:bg-gray-800 hover:bg-gray-300 dark:hover:bg-gray-700 text-black dark:text-white font-bold rounded-xl transition-colors border border-gray-300 dark:border-gray-700 solid-btn"
              >
              Done
            </a>
          </div>
        </div>
      }
    
    </div>
    `,
    styles: [`
    @keyframes fadeInUp {
      from { opacity: 0; transform: translateY(20px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .animate-fade-in-up {
      animation: fadeInUp 0.6s ease-out forwards;
    }
  `]
})
export class WorkoutSummaryComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private workoutService = inject(WorkoutService);
  private programService = inject(ProgramService);
  private analyticsService = inject(AnalyticsService);

  sessionId = signal<string | null>(null);
  session = signal<WorkoutSessionResponse | null>(null);
  exercises = signal<DayExercise[]>([]);
  loggedSets = signal<WorkoutSetResponse[]>([]);
  
  isLoading = signal<boolean>(true);

  chartData: ChartConfiguration['data'] | null = null;
  chartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { grid: { display: false } },
      y: { 
        beginAtZero: true, 
        grid: { color: 'rgba(128, 128, 128, 0.1)' }
      }
    }
  };

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      this.sessionId.set(params.get('id'));
      if (this.sessionId()) {
        this.loadSummaryData();
      }
    });
  }

  loadSummaryData() {
    const id = this.sessionId();
    if (!id) return;

    this.isLoading.set(true);
    
    this.workoutService.getSession(id).subscribe({
      next: (sess) => {
        this.session.set(sess);
        
        this.workoutService.getSets(id).subscribe({
          next: (sets) => {
            this.loggedSets.set(sets);
            
            this.workoutService.getSessionExercises(id).subscribe({
              next: (exs) => {
                const mappedExercises: DayExercise[] = exs.map(e => ({
                  id: e.id,
                  exerciseId: e.exercise.id,
                  exerciseName: e.exercise.name,
                  equipmentBrand: e.exercise.equipmentBrand,
                  isPublic: e.exercise.isPublic,
                  sets: e.sets,
                  reps: e.reps,
                  repsMax: e.repsMax,
                  sortOrder: e.sortOrder,
                  isAmrap: e.isAmrap,
                  unilateral: e.exercise.unilateral,
                  isBodyweight: e.exercise.isBodyweight
                }));
                this.exercises.set(mappedExercises.sort((a, b) => a.sortOrder - b.sortOrder));
                this.buildChartData();
                this.isLoading.set(false);
              },
              error: (err) => {
                console.error('Failed to load exercises', err);
                this.isLoading.set(false);
              }
            });
          },
          error: (err) => {
            console.error('Failed to load sets', err);
            this.isLoading.set(false);
          }
        });
      },
      error: (err) => {
        console.error('Failed to load session', err);
        this.isLoading.set(false);
      }
    });
  }

  buildChartData() {
    const dayId = this.session()?.dayTemplateId;
    const currentSessionId = this.session()?.id;
    if (!dayId) return;

    this.analyticsService.getDayVolume(dayId).subscribe({
      next: (entries: DayVolumeEntry[]) => {
        // Check if current session is in the response (might not be due to race condition with analytics backend processing)
        const hasCurrentSession = entries.some(e => e.sessionId === currentSessionId);
        
        const finalEntries = [...entries];
        if (!hasCurrentSession && currentSessionId) {
          const volume = this.totalVolumeKg();
          if (volume > 0) {
            finalEntries.push({
              sessionDate: this.session()?.performedOn || new Date().toISOString().split('T')[0],
              sessionId: currentSessionId,
              weekNumber: this.session()?.weekNumber || 1,
              totalVolumeKg: volume
            });
            finalEntries.sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));
          }
        }

        if (finalEntries.length === 0) return;

        let accentColor = getComputedStyle(document.documentElement).getPropertyValue('--color-accent-pos').trim() || '#8b5cf6';
        if (/^\d+\s+\d+\s+\d+$/.test(accentColor)) {
          accentColor = `rgb(${accentColor.split(/\s+/).join(', ')})`;
        }
        
        const bgColors = finalEntries.map(e => 
          e.sessionId === currentSessionId ? accentColor : 'rgba(128, 128, 128, 0.3)'
        );

        this.chartData = {
          labels: finalEntries.map(e => e.sessionDate),
          datasets: [{
            data: finalEntries.map(e => e.totalVolumeKg),
            backgroundColor: bgColors,
            borderRadius: 4
          }]
        };
      },
      error: (err) => console.error('Failed to load chart data', err)
    });
  }

  getSetsForExercise(exerciseId: string): WorkoutSetResponse[] {
    return this.loggedSets().filter(s => s.sessionExerciseId === exerciseId);
  }

  getVolumeForExercise(exerciseId: string): number {
    return this.getSetsForExercise(exerciseId)
      .reduce((sum, set) => {
        const reps = Number(set.repsCompleted || 0) + Number(set.repsCompletedRight || 0);
        return sum + (Number(set.weightKg || 0) * reps);
      }, 0);
  }

  hasPrForExercise(exerciseId: string): boolean {
    return this.getSetsForExercise(exerciseId).some(s => s.isNewPr);
  }

  getSessionDurationMinutes(): number | null {
    const session = this.session();
    if (!session) return null;
    if (session.durationSeconds && session.durationSeconds > 0) {
      return Math.max(1, Math.round(session.durationSeconds / 60));
    }
    if (!session.startedAt || !session.completedAt) return null;
    const start = new Date(session.startedAt).getTime();
    const end = new Date(session.completedAt).getTime();
    const diff = end - start;
    return Math.max(1, Math.round(diff / 60000));
  }

  getFormattedSessionDuration(): string | null {
    const session = this.session();
    if (!session) return null;
    let totalSec = session.durationSeconds || 0;
    if (totalSec <= 0 && session.startedAt && session.completedAt) {
      const start = new Date(session.startedAt).getTime();
      const end = new Date(session.completedAt).getTime();
      totalSec = Math.max(0, Math.round((end - start) / 1000));
    }
    if (totalSec <= 0) return null;
    const minutes = Math.round(totalSec / 60);
    if (minutes < 60) {
      return `${Math.max(1, minutes)} min`;
    }
    const hours = Math.floor(minutes / 60);
    const remMins = minutes % 60;
    return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
  }

  totalVolumeKg() {
    return this.loggedSets()
      .reduce((sum, set) => {
        const reps = Number(set.repsCompleted || 0) + Number(set.repsCompletedRight || 0);
        return sum + (Number(set.weightKg || 0) * reps);
      }, 0);
  }
}
