import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { WorkoutDashboardComponent } from './workout-dashboard.component';
import { WorkoutService } from '../../services/workout.service';
import { ProgramService } from '../../../programs/services/program.service';
import { TutorialService } from '../../../../core/services/tutorial.service';
import {
  DayExercise,
  DayTemplate,
  TrainingProgram,
  WeekTemplate,
  WorkoutSessionResponse
} from '../../../../core/types/training.types';

describe('WorkoutDashboardComponent', () => {
  let component: WorkoutDashboardComponent;
  let fixture: ComponentFixture<WorkoutDashboardComponent>;
  let workoutServiceSpy: jasmine.SpyObj<WorkoutService>;
  let programServiceSpy: jasmine.SpyObj<ProgramService>;
  let tutorialServiceSpy: jasmine.SpyObj<TutorialService>;
  let router: Router;

  const mockProgram: TrainingProgram = {
    id: 'prog-1',
    userId: 'user-1',
    name: 'Upper Lower Split',
    durationWeeks: 8,
    isActive: true,
    currentWeek: 2,
    goal: 'BULK',
    isPublic: false,
    createdAt: '2026-01-01T00:00:00Z'
  };

  const mockWeek: WeekTemplate = {
    id: 'week-1',
    programId: 'prog-1',
    name: 'Week 1',
    days: []
  };

  const mockNotStartedDay: DayTemplate = {
    id: 'day-1',
    weekTemplateId: 'week-1',
    name: 'Push Day',
    exercises: []
  };

  const mockCompletedDay: DayTemplate = {
    id: 'day-2',
    weekTemplateId: 'week-1',
    name: 'Pull Day',
    exercises: []
  };

  const mockCompletedSession: WorkoutSessionResponse = {
    id: 'sess-2',
    dayTemplateId: 'day-2',
    dayTemplateName: 'Pull Day',
    performedOn: '2026-12-10',
    weekNumber: 2,
    startedAt: '2026-12-10T10:00:00Z',
    completedAt: '2026-12-10T11:00:00Z'
  };

  const mockExercises: DayExercise[] = [
    {
      id: 'de-2',
      exerciseId: 'ex-2',
      exerciseName: 'Lateral Raise',
      equipmentBrand: 'Cable',
      sets: 3,
      reps: 12,
      repsMax: 15,
      sortOrder: 1,
      isAmrap: false,
      unilateral: true
    },
    {
      id: 'de-1',
      exerciseId: 'ex-1',
      exerciseName: 'Incline Bench Press',
      equipmentBrand: 'Hammer Strength',
      sets: 4,
      sortOrder: 0,
      isAmrap: true,
      unilateral: false
    }
  ];

  beforeEach(async () => {
    workoutServiceSpy = jasmine.createSpyObj<WorkoutService>('WorkoutService', [
      'getActiveSession',
      'getSessions',
      'startSession',
      'deleteSession'
    ]);
    programServiceSpy = jasmine.createSpyObj<ProgramService>('ProgramService', [
      'getPrograms',
      'getWeeks',
      'getDays',
      'getDayExercises',
      'advanceWeek',
      'rateProgram',
      'reorderDays'
    ]);
    tutorialServiceSpy = jasmine.createSpyObj<TutorialService>('TutorialService', [
      'triggerSectionTutorial'
    ]);

    workoutServiceSpy.getActiveSession.and.returnValue(of(null));
    workoutServiceSpy.getSessions.and.returnValue(of([mockCompletedSession]));
    workoutServiceSpy.startSession.and.returnValue(of({
      id: 'sess-new',
      dayTemplateId: 'day-1',
      dayTemplateName: 'Push Day',
      performedOn: '2026-12-14',
      weekNumber: 2,
      startedAt: '2026-12-14T10:00:00Z',
      completedAt: null
    }));

    programServiceSpy.getPrograms.and.returnValue(of([mockProgram]));
    programServiceSpy.getWeeks.and.returnValue(of([mockWeek]));
    programServiceSpy.getDays.and.returnValue(of([mockNotStartedDay, mockCompletedDay]));
    programServiceSpy.getDayExercises.and.returnValue(of(mockExercises));

    await TestBed.configureTestingModule({
      imports: [WorkoutDashboardComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParams: of({ skipRedirect: 'true' }) }
        },
        { provide: WorkoutService, useValue: workoutServiceSpy },
        { provide: ProgramService, useValue: programServiceSpy },
        { provide: TutorialService, useValue: tutorialServiceSpy }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    fixture = TestBed.createComponent(WorkoutDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders the preview eye button on both not-started and completed days', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid="preview-day-day-1"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="preview-day-day-2"]')).not.toBeNull();
  });

  it('loads and sorts day exercises by sortOrder when opening preview', () => {
    const el: HTMLElement = fixture.nativeElement;
    const previewBtn = el.querySelector('[data-testid="preview-day-day-1"]') as HTMLButtonElement;
    previewBtn.click();
    fixture.detectChanges();

    expect(programServiceSpy.getDayExercises).toHaveBeenCalledWith('day-1');
    expect(component.previewExercises().map(e => e.exerciseName)).toEqual([
      'Incline Bench Press',
      'Lateral Raise'
    ]);
    expect(component.previewTotalSets()).toBe(7);

    const modal = el.querySelector('[data-testid="day-preview-modal"]') as HTMLElement;
    expect(modal).not.toBeNull();
    expect(modal.textContent).toContain('Push Day');
    expect(modal.textContent).toContain('2 exercises');
    expect(modal.textContent).toContain('7 total sets');
    expect(modal.textContent).toContain('Incline Bench Press');
    expect(modal.textContent).toContain('Hammer Strength');
    expect(modal.textContent).toContain('AMRAP');
    expect(modal.textContent).toContain('Lateral Raise');
    expect(modal.textContent).toContain('Cable');
    expect(modal.textContent).toContain('UNI');
    expect(modal.textContent).toContain('12-15 reps');
  });

  it('shows Start Session in modal for not-started day and starts session on click', () => {
    component.openPreview(mockNotStartedDay);
    fixture.detectChanges();

    const startBtn = fixture.nativeElement.querySelector(
      '[data-testid="preview-start-session-btn"]'
    ) as HTMLButtonElement;
    expect(startBtn).not.toBeNull();

    startBtn.click();
    fixture.detectChanges();

    expect(component.previewDay()).toBeNull();
    expect(workoutServiceSpy.startSession).toHaveBeenCalledWith(
      jasmine.objectContaining({
        dayTemplateId: 'day-1',
        weekNumber: 2
      })
    );
    expect(router.navigate).toHaveBeenCalledWith(['/workout', 'sess-new']);
  });

  it('shows View Summary in modal for completed day and navigates to the session', () => {
    component.openPreview(mockCompletedDay);
    fixture.detectChanges();

    const openSessionBtn = fixture.nativeElement.querySelector(
      '[data-testid="preview-open-session-btn"]'
    ) as HTMLButtonElement;
    expect(openSessionBtn).not.toBeNull();
    expect(openSessionBtn.textContent?.trim()).toBe('View Summary');

    openSessionBtn.click();
    fixture.detectChanges();

    expect(component.previewDay()).toBeNull();
    expect(router.navigate).toHaveBeenCalledWith(['/workout', 'sess-2']);
  });

  it('closes the preview modal via closePreview and Escape key', () => {
    component.openPreview(mockNotStartedDay);
    fixture.detectChanges();
    expect(component.previewDay()).not.toBeNull();

    component.closePreview();
    fixture.detectChanges();
    expect(component.previewDay()).toBeNull();

    component.openPreview(mockNotStartedDay);
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(component.previewDay()).toBeNull();
  });

  it('sets error state when getDayExercises fails', () => {
    spyOn(console, 'error');
    programServiceSpy.getDayExercises.and.returnValue(throwError(() => new Error('network error')));

    component.openPreview(mockNotStartedDay);
    fixture.detectChanges();

    expect(component.previewError()).toBeTrue();
    expect(component.previewLoading()).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Could not load exercises for this day.');
  });
});
