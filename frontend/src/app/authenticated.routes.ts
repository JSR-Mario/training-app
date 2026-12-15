import { Routes } from '@angular/router';
import { provideCharts } from 'ng2-charts';
import {
  BarController,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip
} from 'chart.js';

export const authenticatedRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/components/base-layout/base-layout.component').then(m => m.BaseLayoutComponent),
    providers: [
      provideCharts({
        registerables: [
          BarController,
          LineController,
          BarElement,
          LineElement,
          PointElement,
          CategoryScale,
          LinearScale,
          Tooltip,
          Legend,
          Filler
        ]
      })
    ],
    children: [
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/pages/dashboard/dashboard.component').then(m => m.DashboardComponent)
      },
      {
        path: 'exercises',
        loadComponent: () => import('./features/exercises/pages/exercise-list/exercise-list.component').then(m => m.ExerciseListComponent)
      },
      {
        path: 'programs',
        loadComponent: () => import('./features/programs/pages/program-list/program-list.component').then(m => m.ProgramListComponent)
      },
      {
        path: 'programs/:id',
        loadComponent: () => import('./features/programs/pages/program-detail/program-detail.component').then(m => m.ProgramDetailComponent)
      },
      {
        path: 'programs/:programId/days/:dayId',
        loadComponent: () => import('./features/programs/pages/day-detail/day-detail.component').then(m => m.DayDetailComponent)
      },
      {
        path: 'workout',
        loadComponent: () => import('./features/workout/pages/workout-dashboard/workout-dashboard.component').then(m => m.WorkoutDashboardComponent)
      },
      {
        path: 'workout/start',
        loadComponent: () => import('./features/workout/pages/start-session/start-session.component').then(m => m.StartSessionComponent)
      },
      {
        path: 'workout/:id',
        loadComponent: () => import('./features/workout/pages/active-workout/active-workout.component').then(m => m.ActiveWorkoutComponent)
      },
      {
        path: 'workout/:id/summary',
        loadComponent: () => import('./features/workout/pages/workout-summary/workout-summary.component').then(m => m.WorkoutSummaryComponent)
      },
      {
        path: 'analytics',
        loadComponent: () => import('./features/analytics/pages/analytics-dashboard/analytics-dashboard.component').then(m => m.AnalyticsDashboardComponent)
      },
      {
        path: 'body-weight',
        loadComponent: () => import('./features/analytics/pages/body-weight-dashboard/body-weight-dashboard.component').then(m => m.BodyWeightDashboardComponent)
      },
      {
        path: 'cardio',
        loadComponent: () => import('./features/analytics/pages/cardio-dashboard/cardio-dashboard.component').then(m => m.CardioDashboardComponent)
      },
      {
        path: 'habits',
        loadComponent: () => import('./features/habits/pages/habit-list/habit-list.component').then(m => m.HabitListComponent)
      },
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full'
      }
    ]
  }
];
