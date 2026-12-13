import { Component, OnInit, inject, signal, computed, effect, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { BaseChartDirective } from 'ng2-charts';
import { ChartConfiguration, ChartType } from 'chart.js';
import { AnalyticsService } from '../../services/analytics.service';
import { ProgramService } from '../../../programs/services/program.service';
import { ExerciseService } from '../../../exercises/services/exercise.service';
import { ExerciseProgressEntry } from '../../../../core/types/analytics.types';
import { finalize, forkJoin, map, switchMap, of, Subject } from 'rxjs';

import { Exercise, ExerciseTarget, DayTemplate, getBodyPartPath } from '../../../../core/types/training.types';
import { ThemeService } from '../../../../core/services/theme.service';

interface ProgramBodyPart {
  id: string;
  name: string;
  checked: boolean;
  color: string;
}

@Component({
  selector: 'app-progress-chart',
  standalone: true,
  imports: [CommonModule, FormsModule, BaseChartDirective],
  templateUrl: './progress-chart.component.html',
  styles: ``
})
export class ProgressChartComponent implements OnInit {
  private analyticsService = inject(AnalyticsService);
  private programService = inject(ProgramService);
  private exerciseService = inject(ExerciseService);
  private themeService = inject(ThemeService);

  // Use Angular 17.1+ input signal for miniMode
  miniMode = input<boolean>(false);

  isLoading = signal(true);
  
  programBodyParts = signal<ProgramBodyPart[]>([]);
  allBodyPartsSelected = computed(() => {
    const parts = this.programBodyParts();
    return parts.length > 0 && parts.every(p => p.checked);
  });
  
  uniqueDayNames = signal<string[]>([]);
  selectedDayFilter = signal<string>('All');
  private programDays: DayTemplate[] = [];

  private catalogExercises: Exercise[] = [];
  // Store mapped data: map of bodyPartId -> entries
  private bodyPartData = new Map<string, { weekNumber: number, dayTemplateId: string, volume: number }[]>();

  public chartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { 
        display: false // We will use our own custom legend/checkboxes
      },
      tooltip: {
        backgroundColor: 'rgba(15, 23, 42, 0.9)', // Slate 900
        titleColor: '#e2e8f0', // Slate 200
        bodyColor: '#e2e8f0', // Slate 200
        padding: 12,
        cornerRadius: 8,
        mode: 'index',
        intersect: false
      }
    },
    scales: {
      x: {
        stacked: true,
        grid: { color: 'rgba(255, 255, 255, 0.05)' },
        ticks: { color: '#94a3b8' } // Slate 400
      },
      y: {
        stacked: true,
        type: 'linear',
        display: true,
        position: 'left',
        grid: { color: 'rgba(255, 255, 255, 0.1)' },
        ticks: { color: '#8b5cf6' }, // Violet 500
        title: { display: true, text: 'Total Volume (kg)', color: '#8b5cf6' }
      }
    },
    interaction: {
      mode: 'nearest',
      axis: 'x',
      intersect: false
    }
  };

  public chartType: ChartType = 'bar';
  public chartData: ChartConfiguration['data'] = {
    labels: [],
    datasets: []
  };

  private colorPalette = [
    '#8b5cf6', // violet
    '#3b82f6', // blue
    '#10b981', // emerald
    '#f59e0b', // amber
    '#ef4444', // red
    '#ec4899', // pink
    '#14b8a6', // teal
    '#f97316', // orange
    '#6366f1', // indigo
    '#84cc16'  // lime
  ];

  programs = signal<{id: string, name: string}[]>([]);
  selectedProgramId = signal<string>('');

  private destroy$ = new Subject<void>();

  constructor() {
    // When selected filters or theme signals change, recalculate the chart data
    effect(() => {
      this.themeService.themeMode();
      this.themeService.positiveColor();
      this.themeService.negativeColor();
      this.updateChart();
    });
    
    // When selected program changes, reload analytics
    effect(() => {
      const pid = this.selectedProgramId();
      if (pid) {
        this.loadProgramData(pid);
      }
    });
  }

  ngOnInit() {
    if (this.miniMode()) {
      this.chartType = 'line';
      this.chartOptions = this.buildMiniChartOptions();
    }
    this.loadPrograms();
  }

  private loadPrograms() {
    this.isLoading.set(true);
    this.programService.getPrograms().subscribe({
      next: (programs) => {
        if (!programs || programs.length === 0) {
          this.isLoading.set(false);
          return;
        }
        
        // Sort active first, then by date desc
        const sorted = [...programs].sort((a, b) => {
          if (a.isActive && !b.isActive) return -1;
          if (!a.isActive && b.isActive) return 1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        });
        
        this.programs.set(sorted.map(p => ({ id: p.id, name: p.name })));
        
        // Default to first (which is active if one exists)
        this.selectedProgramId.set(sorted[0].id);
      },
      error: (err) => {
        console.error('Error loading programs', err);
        this.isLoading.set(false);
      }
    });
  }

  private loadProgramData(programId: string) {
    this.isLoading.set(true);
    this.programBodyParts.set([]);
    this.uniqueDayNames.set([]);
    this.bodyPartData.clear();
    this.resetChart();

    this.programService.getWeeks(programId).pipe(
      switchMap(weeks => {
        if (!weeks || weeks.length === 0) return of([]);
        // Fetch all days for all weeks
        const dayRequests = weeks.map(w => this.programService.getDays(w.id));
        return forkJoin(dayRequests);
      }),
      switchMap(daysArray => {
        const allDays = daysArray.flat();
        this.programDays = allDays;
        
        const uniqueNames = Array.from(new Set(allDays.map(d => d.name))).sort();
        this.uniqueDayNames.set(uniqueNames);

        if (allDays.length === 0) return of([]);
        // Fetch exercises for all days
        const exerciseReqs = allDays.map(d => this.programService.getDayExercises(d.id));
        return forkJoin(exerciseReqs);
      }),
      switchMap(dayExercisesArray => {
        const allDayExercises = dayExercisesArray.flat();
        const uniqueExIds = Array.from(new Set(allDayExercises.map(ex => ex.exerciseId)));
        
        if (uniqueExIds.length === 0) return of([]);

        return this.exerciseService.getExercises().pipe(
          map(catalog => {
            this.catalogExercises = catalog;
            return uniqueExIds;
          })
        );
      }),
      switchMap(uniqueExIds => {
        if (!uniqueExIds || uniqueExIds.length === 0) {
          return of([]);
        }
        
        // Fetch progress for all these unique exercises
        const progressReqs = uniqueExIds.map(id => 
          this.analyticsService.getExerciseProgress(id).pipe(
            map(data => ({ exerciseId: id, data }))
          )
        );
        
        return forkJoin(progressReqs);
      }),
      finalize(() => this.isLoading.set(false))
    ).subscribe({
      next: (results: { exerciseId: string; data: ExerciseProgressEntry[] }[]) => {
        if (!results || results.length === 0) {
          this.resetChart();
          return;
        }

        const bodyPartsSet = new Set<string>();
        const mappedData = new Map<string, { weekNumber: number, dayTemplateId: string, volume: number }[]>();

        for (const res of results) {
          const catEx = this.catalogExercises.find(c => c.id === res.exerciseId);
          if (!catEx || !catEx.targets) {
            continue;
          }

          catEx.targets.forEach((target: ExerciseTarget) => {
             const path = getBodyPartPath(target.bodyPart);
             const bp = path ? path.group : target.bodyPart;
             bodyPartsSet.add(bp);
          });

          res.data.forEach(entry => {
            // fallback to 1 if weekNumber is missing for old data
            const week = entry.weekNumber || 1; 

            catEx.targets.forEach((target: ExerciseTarget) => {
              const path = getBodyPartPath(target.bodyPart);
              const bp = path ? path.group : target.bodyPart;
              const volumeForBp = entry.totalVolumeKg * target.targetValue;
              
              if (!mappedData.has(bp)) mappedData.set(bp, []);
              mappedData.get(bp)!.push({ weekNumber: week, dayTemplateId: entry.dayTemplateId, volume: volumeForBp });
            });
          });
        }

        const bps = Array.from(bodyPartsSet).sort().map((bp, index) => ({
          id: bp,
          name: bp.replace(/_/g, ' '),
          checked: true,
          color: this.colorPalette[index % this.colorPalette.length]
        }));
        
        this.programBodyParts.set(bps);
        this.bodyPartData = mappedData;

        this.updateChart();
      },
      error: (err) => {
        console.error('Error loading program analytics', err);
        this.resetChart();
      }
    });
  }

  toggleBodyPart(bodyPartId: string) {
    const current = this.programBodyParts();
    const bp = current.find(e => e.id === bodyPartId);
    if (bp) {
      bp.checked = !bp.checked;
      this.programBodyParts.set([...current]);
      this.updateChart();
    }
  }

  toggleAllBodyParts(event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    this.programBodyParts.update(parts => parts.map(p => ({ ...p, checked })));
    this.updateChart();
  }

  onFilterChange(event: Event) {
    const target = event.target as HTMLSelectElement;
    this.selectedDayFilter.set(target.value);
    this.updateChart();
  }

  private updateChart() {
    const bodyParts = this.programBodyParts();
    if (bodyParts.length === 0) {
      this.resetChart();
      return;
    }

    const filter = this.selectedDayFilter();
    const validDayIds = new Set(
      this.programDays.filter(d => filter === 'All' || d.name === filter).map(d => d.id)
    );

    const weekSet = new Set<number>();
    const uniqueDaysPerWeek = new Map<number, Set<string>>();
    
    for (const bp of bodyParts) {
      if (!bp.checked) continue;
      const data = this.bodyPartData.get(bp.id);
      if (data) {
        data.forEach(entry => {
          if (validDayIds.has(entry.dayTemplateId) || (!entry.dayTemplateId && filter === 'All')) {
            weekSet.add(entry.weekNumber);
            if (!uniqueDaysPerWeek.has(entry.weekNumber)) {
              uniqueDaysPerWeek.set(entry.weekNumber, new Set());
            }
            if (entry.dayTemplateId) {
              uniqueDaysPerWeek.get(entry.weekNumber)!.add(entry.dayTemplateId);
            }
          }
        });
      }
    }

    if (weekSet.size === 0) {
      this.resetChart();
      return;
    }

    let maxDaysInAWeek = 0;
    uniqueDaysPerWeek.forEach(days => {
      if (days.size > maxDaysInAWeek) {
        maxDaysInAWeek = days.size;
      }
    });

    const sortedWeeks = Array.from(weekSet).sort((a,b) => a - b);
    const latestWeek = sortedWeeks[sortedWeeks.length - 1];
    const latestWeekDays = uniqueDaysPerWeek.get(latestWeek)?.size || 0;
    const isLatestWeekIncomplete = latestWeekDays > 0 && latestWeekDays < maxDaysInAWeek;

    const datasets: ChartConfiguration['data']['datasets'] = [];

    if (this.miniMode()) {
      const dataPoints = sortedWeeks.map(week => {
        let sum = 0;
        for (const bp of bodyParts) {
          if (!bp.checked) continue;
          const raw = this.bodyPartData.get(bp.id) || [];
          for (const entry of raw) {
            if (!validDayIds.has(entry.dayTemplateId) && !(!entry.dayTemplateId && filter === 'All')) continue;
            if (entry.weekNumber === week) {
              sum += entry.volume;
            }
          }
        }
        return sum;
      });

      const n = sortedWeeks.length;
      const fittingPoints: { x: number; y: number }[] = [];
      for (let i = 0; i < n; i++) {
        if (isLatestWeekIncomplete && i === n - 1 && n > 1) {
          continue;
        }
        fittingPoints.push({ x: i, y: dataPoints[i] });
      }

      const trendValues = this.calculateLinearRegression(fittingPoints, n);
      const accentColor = this.getCssVariableValue('--color-accent-pos');
      const seriesValues = trendValues.length > 0 ? trendValues : dataPoints;
      const bounds = this.computeRelativeYBounds(seriesValues);
      this.chartOptions = this.buildMiniChartOptions(bounds?.suggestedMin, bounds?.suggestedMax);

      if (dataPoints.length > 0 && dataPoints.some(v => v >= 0)) {
        datasets.push({
          type: 'line' as const,
          label: 'Trend',
          data: seriesValues,
          borderColor: accentColor,
          borderWidth: 2.5,
          borderDash: [4, 4],
          fill: false,
          tension: 0,
          pointRadius: 0,
          order: 0
        });
      }
    } else {
      const totalDataPoints = sortedWeeks.map(() => 0);

      // Sort body parts by total volume descending so largest volumes sit at the bottom of the stack
      const bodyPartTotals = new Map<string, number>();
      for (const bp of bodyParts) {
        if (!bp.checked) continue;
        const raw = this.bodyPartData.get(bp.id) || [];
        let total = 0;
        for (const entry of raw) {
          if (!validDayIds.has(entry.dayTemplateId) && !(!entry.dayTemplateId && filter === 'All')) continue;
          total += entry.volume;
        }
        bodyPartTotals.set(bp.id, total);
      }

      const sortedBodyParts = [...bodyParts]
        .filter(bp => bp.checked)
        .sort((a, b) => (bodyPartTotals.get(b.id) || 0) - (bodyPartTotals.get(a.id) || 0));

      for (const bp of sortedBodyParts) {
        const raw = this.bodyPartData.get(bp.id) || [];
        const volumeByWeek = new Map<number, number>();
        
        for (const entry of raw) {
          if (!validDayIds.has(entry.dayTemplateId) && !(!entry.dayTemplateId && filter === 'All')) continue;
          const current = volumeByWeek.get(entry.weekNumber) || 0;
          volumeByWeek.set(entry.weekNumber, current + entry.volume);
        }

        const dataPoints = sortedWeeks.map(week => volumeByWeek.get(week) || 0);

        if (dataPoints.some(v => v >= 0)) {
          const bgColors = dataPoints.map((val, i) => 
            (isLatestWeekIncomplete && sortedWeeks[i] === latestWeek) ? bp.color + '55' : bp.color + 'CC'
          );

          datasets.push({
            label: bp.name,
            data: dataPoints,
            backgroundColor: bgColors,
            borderColor: bp.color,
            borderWidth: 1,
            stack: 'Volume',
            order: 1
          });
          
          dataPoints.forEach((val, i) => totalDataPoints[i] += val);
        }
      }

      if (totalDataPoints.some(v => v > 0)) {
        const n = sortedWeeks.length;
        const fittingPoints: { x: number; y: number }[] = [];
        for (let i = 0; i < n; i++) {
          if (isLatestWeekIncomplete && i === n - 1 && n > 1) {
            continue;
          }
          fittingPoints.push({ x: i, y: totalDataPoints[i] });
        }

        const trendValues = this.calculateLinearRegression(fittingPoints, n);
        const accentColor = this.getCssVariableValue('--color-accent-pos');

        if (trendValues.length > 0) {
          datasets.push({
            type: 'line' as const,
            label: 'Trend Line',
            data: trendValues,
            borderColor: accentColor,
            borderWidth: 2.5,
            borderDash: [5, 5],
            fill: false,
            tension: 0,
            pointRadius: 0,
            pointHoverRadius: 4,
            pointBackgroundColor: accentColor,
            stack: 'trend',
            order: -1
          });
        }
      }
    }

    const labels = sortedWeeks.map(w => {
      if (isLatestWeekIncomplete && w === latestWeek) {
        return 'Week ' + w + ' (in progress)';
      }
      return 'Week ' + w;
    });

    this.chartData = {
      labels,
      datasets
    };
  }

  /**
   * Calculates least-squares linear regression values across all points.
   *
   * @param points Array of {x, y} points used for fitting the model.
   * @param totalCount Total number of points to evaluate (0..totalCount-1).
   * @returns Array of projected values for x = 0..totalCount-1.
   */
  private calculateLinearRegression(
    points: { x: number; y: number }[],
    totalCount: number
  ): number[] {
    if (points.length === 0 || totalCount === 0) return [];
    if (points.length === 1) {
      return Array.from({ length: totalCount }, () => points[0].y);
    }

    const k = points.length;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumX2 = 0;

    for (const pt of points) {
      sumX += pt.x;
      sumY += pt.y;
      sumXY += pt.x * pt.y;
      sumX2 += pt.x * pt.x;
    }

    const denominator = k * sumX2 - sumX * sumX;
    const slope = denominator !== 0 ? (k * sumXY - sumX * sumY) / denominator : 0;
    const intercept = (sumY - slope * sumX) / k;

    const result: number[] = [];
    for (let i = 0; i < totalCount; i++) {
      const val = slope * i + intercept;
      result.push(Math.max(0, Math.round(val * 10) / 10));
    }
    return result;
  }

  private buildMiniChartOptions(
    suggestedMin?: number,
    suggestedMax?: number
  ): ChartConfiguration['options'] {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { enabled: false }
      },
      scales: {
        x: {
          display: true,
          grid: { display: false },
          ticks: { color: '#94a3b8', font: { size: 10 } }
        },
        y: {
          display: true,
          position: 'right',
          beginAtZero: false,
          suggestedMin,
          suggestedMax,
          grid: { color: 'rgba(255, 255, 255, 0.05)' },
          ticks: { color: '#94a3b8', font: { size: 10 }, maxTicksLimit: 5 }
        }
      }
    };
  }

  private computeRelativeYBounds(
    values: number[]
  ): { suggestedMin: number; suggestedMax: number } | null {
    const valid = values.filter(v => Number.isFinite(v));
    if (valid.length === 0) return null;

    const minVal = Math.min(...valid);
    const maxVal = Math.max(...valid);
    if (maxVal <= 0) {
      return { suggestedMin: 0, suggestedMax: 10 };
    }

    const mid = (minVal + maxVal) / 2;
    const span = maxVal - minVal;
    const halfRange = Math.max((span / 2) * 1.2, mid * 0.05);

    return {
      suggestedMin: Math.max(0, Math.floor(mid - halfRange)),
      suggestedMax: Math.ceil(mid + halfRange)
    };
  }

  private resetChart() {
    if (this.miniMode()) {
      this.chartOptions = this.buildMiniChartOptions();
    }
    this.chartData = { labels: [], datasets: [] };
  }

  private getCssVariableValue(variableName: string): string {
    if (typeof window === 'undefined') return '#3b82f6';
    let val = getComputedStyle(document.documentElement).getPropertyValue(variableName).trim();
    if (!val) return '#3b82f6';
    if (/^\d+\s+\d+\s+\d+$/.test(val)) {
      val = `rgb(${val.split(/\s+/).join(', ')})`;
    }
    return val;
  }
}
