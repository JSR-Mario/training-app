import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActiveWorkoutComponent } from './active-workout.component';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, UrlTree } from '@angular/router';
import { EMPTY, of, throwError } from 'rxjs';
import { WorkoutService } from '../../services/workout.service';
import { ProgramService } from '../../../programs/services/program.service';
import { ExerciseService } from '../../../exercises/services/exercise.service';
import { BodyWeightService } from '../../../analytics/services/body-weight.service';
import { AnalyticsService } from '../../../analytics/services/analytics.service';
import { DayExercise, WorkoutSetResponse, WorkoutSessionResponse } from '../../../../core/types/training.types';

describe('ActiveWorkoutComponent', () => {
  let component: ActiveWorkoutComponent;
  let fixture: ComponentFixture<ActiveWorkoutComponent>;

  beforeEach(async () => {
    const workoutServiceSpy = jasmine.createSpyObj('WorkoutService', [
      'createSession', 'getActiveSession', 'startSession', 'getSession', 'deleteSession',
      'completeSession', 'uncompleteSession', 'pauseSession', 'resumeSession', 'updateSessionNotes',
      'updateExerciseRating', 'deleteExerciseRating', 'getSets', 'logSet', 'updateSet', 'deleteSet',
      'getSuggestions', 'getSessionExercises', 'addSessionExercise', 'removeSessionExercise',
      'replaceSessionExercise', 'reorderSessionExercises', 'syncSession', 'updateSessionExercise'
    ]);
    const mockSession = {
      id: 'test-id',
      programId: 'p1',
      dayId: 'd1',
      durationSeconds: 0,
      startedAt: '2026-01-01T00:00:00Z',
      completedAt: null,
      notes: ''
    };
    workoutServiceSpy.getActiveSession.and.returnValue(of(null));
    workoutServiceSpy.getSession.and.returnValue(of(mockSession));
    workoutServiceSpy.syncSession.and.returnValue(of(mockSession));
    workoutServiceSpy.getSets.and.returnValue(of([]));
    workoutServiceSpy.getSessionExercises.and.returnValue(of([]));
    workoutServiceSpy.getSuggestions.and.returnValue(of([]));
    workoutServiceSpy.updateExerciseRating.and.returnValue(of({ ratings: [] }));
    workoutServiceSpy.deleteExerciseRating.and.returnValue(of({ ratings: [] }));

    const programServiceSpy = jasmine.createSpyObj('ProgramService', ['getDayDetail']);
    const exerciseServiceSpy = jasmine.createSpyObj('ExerciseService', ['getExercises', 'createExercise']);
    const bodyWeightServiceSpy = jasmine.createSpyObj('BodyWeightService', ['getWeightEntries']);
    const analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', ['getVolumeHistory']);

    exerciseServiceSpy.getExercises.and.returnValue(of([]));
    bodyWeightServiceSpy.getWeightEntries.and.returnValue(of([]));

    await TestBed.configureTestingModule({
      imports: [ActiveWorkoutComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { 
          provide: ActivatedRoute, 
          useValue: { 
            snapshot: { paramMap: { get: () => 'test-id' } }, 
            paramMap: of({ get: () => 'test-id' }),
            queryParams: of({}) 
          } 
        },
        {
          provide: Router,
          useValue: {
            ...jasmine.createSpyObj('Router', ['navigate', 'createUrlTree', 'serializeUrl']),
            events: EMPTY,
            createUrlTree: jasmine.createSpy('createUrlTree').and.returnValue({} as UrlTree),
            serializeUrl: jasmine.createSpy('serializeUrl').and.returnValue('/analytics')
          }
        },
        { provide: WorkoutService, useValue: workoutServiceSpy },
        { provide: ProgramService, useValue: programServiceSpy },
        { provide: ExerciseService, useValue: exerciseServiceSpy },
        { provide: BodyWeightService, useValue: bodyWeightServiceSpy },
        { provide: AnalyticsService, useValue: analyticsServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ActiveWorkoutComponent);
    component = fixture.componentInstance;
  });

  it('should create component', () => {
    expect(component).toBeTruthy();
  });

  it('should clamp tooltip left boundary to 16px when trigger icon is near left screen edge', () => {
    const mockButton = document.createElement('button');
    spyOn(mockButton, 'getBoundingClientRect').and.returnValue({
      left: 10,
      right: 34,
      top: 100,
      bottom: 124,
      width: 24,
      height: 24,
      x: 10,
      y: 100,
      toJSON: () => ({})
    });

    const mockEvent = { currentTarget: mockButton } as unknown as Event;
    component.toggleIconTooltip('ex1-fatigue', mockEvent);

    expect(component.activeIconTooltip()).toBe('ex1-fatigue');
    const pos = component.tooltipPosition();
    expect(pos).not.toBeNull();
    expect(pos!.left).toBe(16); // Clamped to min margin 16px
    expect(pos!.top).toBe(132); // rect.bottom (124) + 8
  });

  it('should clamp tooltip right boundary when trigger icon is near right screen edge', () => {
    const screenWidth = window.innerWidth;
    const mockButton = document.createElement('button');
    spyOn(mockButton, 'getBoundingClientRect').and.returnValue({
      left: screenWidth - 20,
      right: screenWidth + 4,
      top: 100,
      bottom: 124,
      width: 24,
      height: 24,
      x: screenWidth - 20,
      y: 100,
      toJSON: () => ({})
    });

    const mockEvent = { currentTarget: mockButton } as unknown as Event;
    component.toggleIconTooltip('ex1-weight', mockEvent);

    const pos = component.tooltipPosition();
    expect(pos).not.toBeNull();
    // left + tooltipWidth (208) should be <= screenWidth - 16
    expect(pos!.left + 208).toBeLessThanOrEqual(screenWidth - 16);
  });

  it('should dismiss active tooltip on document click / scroll', () => {
    component.activeIconTooltip.set('ex1-fatigue');
    component.tooltipPosition.set({ left: 50, top: 100, arrowLeft: 20 });

    component.onDocumentClickOrScroll();

    expect(component.activeIconTooltip()).toBeNull();
    expect(component.tooltipPosition()).toBeNull();
  });

  describe('activeLoggingExercise — dynamic target', () => {
    const ex1: DayExercise = {
      id: 'ex1', exerciseName: 'Leg Extension', sets: 3, reps: 10, sortOrder: 0,
      exerciseId: 'e1', repsMax: undefined, isAmrap: false, unilateral: false, isBodyweight: false
    };
    const ex2: DayExercise = {
      id: 'ex2', exerciseName: 'Leg Curl', sets: 3, reps: 10, sortOrder: 1,
      exerciseId: 'e2', repsMax: undefined, isAmrap: false, unilateral: false, isBodyweight: false
    };

    beforeEach(() => {
      component.exercises.set([ex1, ex2]);
      component.loggedSets.set([]);
      component.activeLoggingExerciseId.set(null);
    });

    it('defaults to first incomplete exercise when nothing is touched', () => {
      expect(component.activeLoggingExercise()?.id).toBe('ex1');
    });

    it('follows last touched exercise when user interacts with second card inputs', () => {
      component.markExerciseTouched('ex2');
      expect(component.activeLoggingExercise()?.id).toBe('ex2');
    });

    it('updates target exercise when rating is set for that exercise', () => {
      component.sessionId.set('sess-1');
      component.session.set({ id: 'sess-1' } as unknown as WorkoutSessionResponse);
      component.setRating('ex2', 8);
      expect(component.activeLoggingExercise()?.id).toBe('ex2');
    });

    it('retains target after logging set if exercise is not yet complete', () => {
      component.markExerciseTouched('ex2');
      const set1: WorkoutSetResponse = {
        id: 's1', sessionId: 'sess-1', sessionExerciseId: 'ex2', setNumber: 1, weightKg: 50,
        repsCompleted: 10, repsCompletedRight: undefined, loggedAt: new Date().toISOString(),
        performanceStatus: 'GOOD', isNewPr: false, previousPrWeight: undefined, previousPrReps: undefined
      };
      component.loggedSets.set([set1]);
      expect(component.activeLoggingExercise()?.id).toBe('ex2');
    });

    it('falls back to next incomplete exercise when touched exercise completes all sets', () => {
      component.markExerciseTouched('ex1');
      const set1: WorkoutSetResponse = {
        id: 's1', sessionId: 'sess-1', sessionExerciseId: 'ex1', setNumber: 1, weightKg: 50,
        repsCompleted: 10, repsCompletedRight: undefined, loggedAt: new Date().toISOString(),
        performanceStatus: 'GOOD', isNewPr: false, previousPrWeight: undefined, previousPrReps: undefined
      };
      const set2: WorkoutSetResponse = {
        id: 's2', sessionId: 'sess-1', sessionExerciseId: 'ex1', setNumber: 2, weightKg: 50,
        repsCompleted: 10, repsCompletedRight: undefined, loggedAt: new Date().toISOString(),
        performanceStatus: 'GOOD', isNewPr: false, previousPrWeight: undefined, previousPrReps: undefined
      };
      const set3: WorkoutSetResponse = {
        id: 's3', sessionId: 'sess-1', sessionExerciseId: 'ex1', setNumber: 3, weightKg: 50,
        repsCompleted: 10, repsCompletedRight: undefined, loggedAt: new Date().toISOString(),
        performanceStatus: 'GOOD', isNewPr: false, previousPrWeight: undefined, previousPrReps: undefined
      };

      component.loggedSets.set([set1, set2, set3]);
      expect(component.activeLoggingExercise()?.id).toBe('ex2');
    });

    it('formats active live timer display correctly when running and when paused', () => {
      const now = new Date().toISOString();
      component.session.set({
        id: 'sess-1',
        durationSeconds: 120,
        lastResumedAt: now,
        pausedAt: null,
        completedAt: null
      } as unknown as WorkoutSessionResponse);

      expect(component.isPaused()).toBeFalse();
      expect(component.formattedTimerDisplay()).toMatch(/\d{2}:\d{2}/);

      component.session.set({
        id: 'sess-1',
        durationSeconds: 120,
        lastResumedAt: now,
        pausedAt: now,
        completedAt: null
      } as unknown as WorkoutSessionResponse);

      expect(component.isPaused()).toBeTrue();
      expect(component.formattedTimerDisplay()).toBe('02:00');
    });

    it('determines exercise completion accurately', () => {
      expect(component.isExerciseCompleted('ex1', 3)).toBeFalse();

      const set1: WorkoutSetResponse = {
        id: 's1', sessionId: 'sess-1', sessionExerciseId: 'ex1', setNumber: 1, weightKg: 50,
        repsCompleted: 10, repsCompletedRight: undefined, loggedAt: new Date().toISOString(),
        performanceStatus: 'GOOD', isNewPr: false, previousPrWeight: undefined, previousPrReps: undefined
      };
      const set2: WorkoutSetResponse = {
        id: 's2', sessionId: 'sess-1', sessionExerciseId: 'ex1', setNumber: 2, weightKg: 50,
        repsCompleted: 10, repsCompletedRight: undefined, loggedAt: new Date().toISOString(),
        performanceStatus: 'GOOD', isNewPr: false, previousPrWeight: undefined, previousPrReps: undefined
      };
      const set3: WorkoutSetResponse = {
        id: 's3', sessionId: 'sess-1', sessionExerciseId: 'ex1', setNumber: 3, weightKg: 50,
        repsCompleted: 10, repsCompletedRight: undefined, loggedAt: new Date().toISOString(),
        performanceStatus: 'GOOD', isNewPr: false, previousPrWeight: undefined, previousPrReps: undefined
      };

      component.loggedSets.set([set1, set2, set3]);
      expect(component.isExerciseCompleted('ex1', 3)).toBeTrue();
    });

    it('tracks per-exercise logging state accurately', () => {
      expect(component.isLogging('ex1')).toBeFalse();
      component.isLoggingExercise.update(s => new Set(s).add('ex1'));
      expect(component.isLogging('ex1')).toBeTrue();
      expect(component.isLogging('ex2')).toBeFalse();
    });

    it('toggles AMRAP and adjusts reps validation accordingly', () => {
      component.ngOnInit();
      component.openAddExercise();
      expect(component.exerciseForm.get('isAmrap')?.value).toBeFalse();

      component.onExerciseSelected({
        id: 'ex-100',
        userId: 'u1',
        name: 'Pull Up',
        unilateral: false,
        spinalLoading: false,
        isBodyweight: true,
        isPublic: false,
        targets: [],
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z'
      });

      // Initially not AMRAP, reps is required
      component.exerciseForm.patchValue({ reps: null });
      expect(component.exerciseForm.valid).toBeFalse();

      // Toggle AMRAP to true -> reps should not be required
      component.exerciseForm.patchValue({ isAmrap: true });
      expect(component.exerciseForm.valid).toBeTrue();
    });

    it('reloads workout data and suggestions upon adding a new exercise', () => {
      const workoutService = TestBed.inject(WorkoutService);
      const workoutSpy = spyOn(component, 'loadWorkoutData').and.callThrough();
      (workoutService.addSessionExercise as jasmine.Spy).and.returnValue(of({
        id: 'se-100',
        sessionId: 'test-id',
        exercise: { id: 'ex-100', name: 'Pull Up', isPublic: false, unilateral: false, isBodyweight: true },
        sets: 3,
        reps: 10,
        sortOrder: 1,
        isAmrap: false
      }));

      component.session.set({
        id: 'test-id',
        dayTemplateId: 'dt-1',
        dayTemplateName: 'Push Day',
        performedOn: '2026-01-01',
        weekNumber: 1,
        durationSeconds: 0,
        startedAt: '2026-01-01T00:00:00Z',
        completedAt: null,
        notes: ''
      });

      component.exerciseForm.patchValue({
        exerciseId: 'ex-100',
        sets: 3,
        reps: 10,
        repsMax: null,
        isAmrap: false
      });

      component.onSubmitExercise();

      expect(workoutService.addSessionExercise).toHaveBeenCalledWith('test-id', {
        exerciseId: 'ex-100',
        sets: 3,
        reps: 10,
        repsMax: undefined,
        isAmrap: false,
        saveToDayTemplate: true
      });
      expect(workoutSpy).toHaveBeenCalled();
    });

    it('should edit exercise targets and reload workout data', () => {
      const workoutSpy = spyOn(component, 'loadWorkoutData');
      const workoutService = TestBed.inject(WorkoutService);
      (workoutService.updateSessionExercise as jasmine.Spy).and.returnValue(of({
        id: 'se-1',
        sessionId: 'test-id',
        exercise: { id: 'ex-1', name: 'Bench Press', isPublic: false, unilateral: false, isBodyweight: false },
        sets: 4,
        reps: 12,
        sortOrder: 0,
        isAmrap: false
      }));

      component.sessionId.set('test-id');
      component.editingTargetExerciseId.set('se-1');
      component.editTargetForm.patchValue({
        sets: 4,
        reps: 12,
        repsMax: null,
        isAmrap: false,
        saveToDayTemplate: true
      });

      component.confirmEditTargets();

      expect(workoutService.updateSessionExercise).toHaveBeenCalledWith('test-id', 'se-1', {
        sets: 4,
        reps: 12,
        repsMax: undefined,
        isAmrap: false,
        saveToDayTemplate: true
      });
      expect(workoutSpy).toHaveBeenCalled();
    });

    it('should default both permanent remove toggles to false when prompting removal', () => {
      component.confirmRemoveSaveToDayTemplate.set(true);
      component.confirmRemoveFromOtherDays.set(true);

      component.promptRemoveExercise('se-1');

      expect(component.confirmRemoveExerciseId()).toBe('se-1');
      expect(component.confirmRemoveSaveToDayTemplate()).toBeFalse();
      expect(component.confirmRemoveFromOtherDays()).toBeFalse();
    });

    it('should synchronize permanent remove toggles when enabling other days or disabling current day', () => {
      component.promptRemoveExercise('se-1');

      component.onToggleRemoveFromOtherDays(true);
      expect(component.confirmRemoveFromOtherDays()).toBeTrue();
      expect(component.confirmRemoveSaveToDayTemplate()).toBeTrue();

      component.onToggleRemoveSaveToDayTemplate(false);
      expect(component.confirmRemoveSaveToDayTemplate()).toBeFalse();
      expect(component.confirmRemoveFromOtherDays()).toBeFalse();
    });

    it('should remove exercise from workout and reload data', () => {
      const workoutSpy = spyOn(component, 'loadWorkoutData');
      const workoutService = TestBed.inject(WorkoutService);
      (workoutService.removeSessionExercise as jasmine.Spy).and.returnValue(of(undefined));

      component.sessionId.set('test-id');
      component.confirmRemoveSaveToDayTemplate.set(true);
      component.confirmRemoveFromOtherDays.set(false);
      component.confirmRemoveExercise('se-1');

      expect(workoutService.removeSessionExercise).toHaveBeenCalledWith('test-id', 'se-1', true, false);
      expect(workoutSpy).toHaveBeenCalled();
    });

    it('should pass removeFromOtherDays true when both permanent toggles are enabled', () => {
      const workoutSpy = spyOn(component, 'loadWorkoutData');
      const workoutService = TestBed.inject(WorkoutService);
      (workoutService.removeSessionExercise as jasmine.Spy).and.returnValue(of(undefined));

      component.sessionId.set('test-id');
      component.promptRemoveExercise('se-1');
      component.onToggleRemoveFromOtherDays(true);
      component.confirmRemoveExercise('se-1');

      expect(workoutService.removeSessionExercise).toHaveBeenCalledWith('test-id', 'se-1', true, true);
      expect(component.confirmRemoveSaveToDayTemplate()).toBeFalse();
      expect(component.confirmRemoveFromOtherDays()).toBeFalse();
      expect(workoutSpy).toHaveBeenCalled();
    });

    it('should swap exercise positions, update sort orders and call reorderSessionExercises', () => {
      const workoutService = TestBed.inject(WorkoutService);
      (workoutService.reorderSessionExercises as jasmine.Spy).and.returnValue(of([]));

      component.sessionId.set('test-id');
      const ex1: DayExercise = {
        id: 'se-1', exerciseId: 'e1', exerciseName: 'Bench Press', sets: 3, reps: 10, sortOrder: 0,
        isAmrap: false, unilateral: false, isBodyweight: false
      };
      const ex2: DayExercise = {
        id: 'se-2', exerciseId: 'e2', exerciseName: 'Incline Dumbbell Press', sets: 3, reps: 10, sortOrder: 1,
        isAmrap: false, unilateral: false, isBodyweight: false
      };
      component.exercises.set([ex1, ex2]);

      // Move second exercise up
      component.moveExercise('se-2', -1);

      expect(component.exercises()[0].id).toBe('se-2');
      expect(component.exercises()[0].sortOrder).toBe(0);
      expect(component.exercises()[1].id).toBe('se-1');
      expect(component.exercises()[1].sortOrder).toBe(1);

      expect(workoutService.reorderSessionExercises).toHaveBeenCalledWith('test-id', [
        { id: 'se-2', sortOrder: 0 },
        { id: 'se-1', sortOrder: 1 }
      ]);
    });

    it('should rollback exercise positions if reorderSessionExercises fails', () => {
      const workoutService = TestBed.inject(WorkoutService);
      (workoutService.reorderSessionExercises as jasmine.Spy).and.returnValue(throwError(() => new Error('Network error')));

      component.sessionId.set('test-id');
      const ex1: DayExercise = {
        id: 'se-1', exerciseId: 'e1', exerciseName: 'Bench Press', sets: 3, reps: 10, sortOrder: 0,
        isAmrap: false, unilateral: false, isBodyweight: false
      };
      const ex2: DayExercise = {
        id: 'se-2', exerciseId: 'e2', exerciseName: 'Incline Dumbbell Press', sets: 3, reps: 10, sortOrder: 1,
        isAmrap: false, unilateral: false, isBodyweight: false
      };
      component.exercises.set([ex1, ex2]);

      component.moveExercise('se-2', -1);

      // Should be rolled back to original order
      expect(component.exercises()[0].id).toBe('se-1');
      expect(component.exercises()[1].id).toBe('se-2');
    });

    it('should render large Move Up and Move Down buttons without per-row mini buttons in the options modal', () => {
      const workoutService = TestBed.inject(WorkoutService);
      (workoutService.reorderSessionExercises as jasmine.Spy).and.returnValue(of([]));

      fixture.detectChanges();

      component.isLoading.set(false);
      component.sessionId.set('test-id');
      component.session.set({
        id: 'test-id',
        dayTemplateId: 'dt-1',
        dayTemplateName: 'Push Day',
        performedOn: '2026-01-01',
        weekNumber: 1,
        durationSeconds: 0,
        startedAt: '2026-01-01T00:00:00Z',
        completedAt: null,
        notes: ''
      });
      const firstEx: DayExercise = {
        id: 'se-1', exerciseId: 'e1', exerciseName: 'Bench Press', sets: 3, reps: 10, sortOrder: 0,
        isAmrap: false, unilateral: false, isBodyweight: false
      };
      const secondEx: DayExercise = {
        id: 'se-2', exerciseId: 'e2', exerciseName: 'Incline Dumbbell Press', sets: 3, reps: 10, sortOrder: 1,
        isAmrap: false, unilateral: false, isBodyweight: false
      };
      component.exercises.set([firstEx, secondEx]);
      component.initForms([firstEx, secondEx]);
      component.openOptionsModal('se-1');
      fixture.detectChanges();

      const host: HTMLElement = fixture.nativeElement;
      const buttons = Array.from(host.querySelectorAll('button'));
      const moveUpBtn = buttons.find(b => b.textContent?.includes('Move Up')) as HTMLButtonElement | undefined;
      const moveDownBtn = buttons.find(b => b.textContent?.includes('Move Down')) as HTMLButtonElement | undefined;

      expect(moveUpBtn).toBeDefined();
      expect(moveDownBtn).toBeDefined();
      expect(moveUpBtn!.disabled).toBeTrue();
      expect(moveDownBtn!.disabled).toBeFalse();

      const item1El = host.querySelector('#reorder-item-se-1');
      const item2El = host.querySelector('#reorder-item-se-2');
      expect(item1El).not.toBeNull();
      expect(item2El).not.toBeNull();
      expect(item1El!.querySelectorAll('button').length).toBe(0);
      expect(item2El!.querySelectorAll('button').length).toBe(0);

      moveDownBtn!.click();
      fixture.detectChanges();

      expect(component.exercises()[1].id).toBe('se-1');
      expect(workoutService.reorderSessionExercises).toHaveBeenCalledWith('test-id', [
        { id: 'se-2', sortOrder: 0 },
        { id: 'se-1', sortOrder: 1 }
      ]);
      expect(moveUpBtn!.disabled).toBeFalse();
      expect(moveDownBtn!.disabled).toBeTrue();
    });

    it('should return suggestion for next set correctly', () => {
      const suggMap = new Map();
      suggMap.set('se-1', {
        dayExerciseId: 'se-1',
        exerciseId: 'e1',
        suggestedWeightKg: 100,
        suggestedReps: 11,
        hadFatigueLastWeek: false,
        suggestAddWeight: false,
        repRangeChanged: true,
        previousSets: [
          { setNumber: 1, weightKg: 100, reps: 11, repsRight: null },
          { setNumber: 2, weightKg: 100, reps: 10, repsRight: null }
        ]
      });
      component.suggestions.set(suggMap);
      component.loggedSets.set([]);

      const nextSetSuggestion = component.getSuggestionForNextSet('se-1');
      expect(nextSetSuggestion).toBeDefined();
      expect(nextSetSuggestion?.weightKg).toBe(100);
      expect(nextSetSuggestion?.reps).toBe(11);
    });
  });

  describe('SUSPICIOUS set warnings and sibling sync', () => {
    const ex1: DayExercise = {
      id: 'ex1', exerciseName: 'Lateral Raise', sets: 3, reps: 10, sortOrder: 0,
      exerciseId: 'e1', repsMax: 12, isAmrap: false, unilateral: false, isBodyweight: false
    };

    beforeEach(() => {
      component.sessionId.set('test-id');
      component.session.set({
        id: 'test-id',
        dayTemplateId: 'dt-1',
        dayTemplateName: 'Push Day',
        performedOn: '2026-01-01',
        weekNumber: 1,
        durationSeconds: 0,
        startedAt: '2026-01-01T00:00:00Z',
        completedAt: null,
        notes: ''
      });
      component.exercises.set([ex1]);
      component.initForms([ex1]);
    });

    it('returns amber styling classes and detects suspicious sets for an exercise', () => {
      expect(component.getPerfContainerClass('SUSPICIOUS')).toContain('border-amber-500');
      expect(component.getPerfBadgeClass('SUSPICIOUS')).toContain('bg-amber-500');
      expect(component.getPerfTextClass('SUSPICIOUS')).toContain('text-amber-600');
      expect(component.getPerfSubtextClass('SUSPICIOUS')).toContain('text-amber-600');

      const set1: WorkoutSetResponse = {
        id: 's1', sessionId: 'test-id', sessionExerciseId: 'ex1', setNumber: 1, weightKg: 20,
        repsCompleted: 10, loggedAt: '2026-01-01T00:01:00Z', performanceStatus: 'GOOD', isNewPr: false
      };
      const set2: WorkoutSetResponse = {
        id: 's2', sessionId: 'test-id', sessionExerciseId: 'ex1', setNumber: 2, weightKg: 200,
        repsCompleted: 10, loggedAt: '2026-01-01T00:02:00Z', performanceStatus: 'SUSPICIOUS', isNewPr: false
      };

      component.loggedSets.set([set1]);
      expect(component.hasSuspiciousSetForExercise('ex1')).toBeFalse();

      component.loggedSets.set([set1, set2]);
      expect(component.hasSuspiciousSetForExercise('ex1')).toBeTrue();
    });

    it('refreshes session sets after logging a subsequent set', () => {
      const workoutService = TestBed.inject(WorkoutService);
      const set1: WorkoutSetResponse = {
        id: 's1', sessionId: 'test-id', sessionExerciseId: 'ex1', setNumber: 1, weightKg: 20,
        repsCompleted: 10, loggedAt: '2026-01-01T00:01:00Z', performanceStatus: 'GOOD', isNewPr: false
      };
      const set2: WorkoutSetResponse = {
        id: 's2', sessionId: 'test-id', sessionExerciseId: 'ex1', setNumber: 2, weightKg: 200,
        repsCompleted: 10, loggedAt: '2026-01-01T00:02:00Z', performanceStatus: 'SUSPICIOUS', isNewPr: false
      };

      component.loggedSets.set([set1]);
      component.getForm('ex1').patchValue({ weightKg: 200, repsCompleted: 10 });
      (workoutService.logSet as jasmine.Spy).and.returnValue(of(set2));
      (workoutService.getSets as jasmine.Spy).and.returnValue(of([set1, set2]));
      (workoutService.getSets as jasmine.Spy).calls.reset();

      component.logSet(ex1);

      expect(workoutService.getSets).toHaveBeenCalledWith('test-id');
      expect(component.loggedSets().length).toBe(2);
    });

    it('syncs Next Set form and refreshes session sets after editing a typo set', () => {
      const workoutService = TestBed.inject(WorkoutService);
      const typoSet: WorkoutSetResponse = {
        id: 's1', sessionId: 'test-id', sessionExerciseId: 'ex1', setNumber: 1, weightKg: 200,
        repsCompleted: 10, loggedAt: '2026-01-01T00:01:00Z', performanceStatus: 'SUSPICIOUS', isNewPr: false
      };
      const fixedSet: WorkoutSetResponse = {
        ...typoSet, weightKg: 20, performanceStatus: 'GOOD'
      };

      component.loggedSets.set([typoSet]);
      component.getForm('ex1').patchValue({ weightKg: '200', repsCompleted: 10 });
      component.startEditSet(typoSet, 'ex1');
      component.editSetForm.patchValue({ weightKg: 20, repsCompleted: 10 });

      (workoutService.updateSet as jasmine.Spy).and.returnValue(of(fixedSet));
      (workoutService.getSets as jasmine.Spy).and.returnValue(of([fixedSet]));
      (workoutService.getSets as jasmine.Spy).calls.reset();

      component.saveEditSet('ex1');

      expect(workoutService.getSets).toHaveBeenCalledWith('test-id');
      expect(component.getForm('ex1').value.weightKg).toBe('20');
    });

    it('refreshes session sets after deleting a set', () => {
      const workoutService = TestBed.inject(WorkoutService);
      spyOn(window, 'confirm').and.returnValue(true);

      const set1: WorkoutSetResponse = {
        id: 's1', sessionId: 'test-id', sessionExerciseId: 'ex1', setNumber: 1, weightKg: 20,
        repsCompleted: 10, loggedAt: '2026-01-01T00:01:00Z', performanceStatus: 'GOOD', isNewPr: false
      };
      component.loggedSets.set([set1]);
      (workoutService.deleteSet as jasmine.Spy).and.returnValue(of(undefined));
      (workoutService.getSets as jasmine.Spy).and.returnValue(of([]));
      (workoutService.getSets as jasmine.Spy).calls.reset();

      component.deleteSet('s1');

      expect(workoutService.getSets).toHaveBeenCalledWith('test-id');
    });

    it('warns in completeWorkout confirm dialog when suspicious sets remain', () => {
      const workoutService = TestBed.inject(WorkoutService);
      const confirmSpy = spyOn(window, 'confirm').and.returnValue(false);
      const suspiciousSet: WorkoutSetResponse = {
        id: 's2', sessionId: 'test-id', sessionExerciseId: 'ex1', setNumber: 2, weightKg: 200,
        repsCompleted: 10, loggedAt: '2026-01-01T00:02:00Z', performanceStatus: 'SUSPICIOUS', isNewPr: false
      };
      component.loggedSets.set([suspiciousSet]);

      component.completeWorkout();

      expect(confirmSpy).toHaveBeenCalled();
      const message = confirmSpy.calls.mostRecent().args[0];
      expect(message).toContain('Check Input');
      expect(message).toContain('Lateral Raise');
      expect(workoutService.completeSession).not.toHaveBeenCalled();
    });
  });
});


