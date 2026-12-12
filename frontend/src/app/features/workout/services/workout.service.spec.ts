import { TestBed } from '@angular/core/testing';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { WorkoutService } from './workout.service';
import { 
  WorkoutSessionRequest, 
  WorkoutSessionResponse, 
  WorkoutSetRequest, 
  WorkoutSetResponse 
} from '../../../core/types/training.types';

describe('WorkoutService', () => {
  let service: WorkoutService;
  let httpMock: HttpTestingController;

  const mockSessionResponse: WorkoutSessionResponse = {
    id: '123',
    dayTemplateId: 'day-1',
    dayTemplateName: 'Push Day',
    performedOn: '2023-10-27',
    weekNumber: 1,
    startedAt: '2023-10-27T09:00:00Z',
    completedAt: null
  };

  const mockSetResponse: WorkoutSetResponse = {
    id: 'set-1',
    sessionId: '123',
    sessionExerciseId: 'day-ex-1',
    setNumber: 1,
    repsCompleted: 10,
    weightKg: 100,
    loggedAt: '2023-10-27T10:00:00Z'
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        WorkoutService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(WorkoutService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should get sessions by programId and weekNumber', () => {
    service.getSessions('prog-1', 1).subscribe(sessions => {
      expect(sessions.length).toBe(1);
      expect(sessions[0]).toEqual(mockSessionResponse);
    });

    const req = httpMock.expectOne('/api/v1/training/sessions?programId=prog-1&weekNumber=1');
    expect(req.request.method).toBe('GET');
    req.flush([mockSessionResponse]);
  });

  it('should start a session', () => {
    const request: WorkoutSessionRequest = {
      dayTemplateId: 'day-1',
      performedOn: '2023-10-27',
      weekNumber: 1
    };

    service.startSession(request).subscribe(session => {
      expect(session).toEqual(mockSessionResponse);
    });

    const req = httpMock.expectOne('/api/v1/training/sessions');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush(mockSessionResponse);
  });

  it('should get a session by id', () => {
    service.getSession('123').subscribe(session => {
      expect(session).toEqual(mockSessionResponse);
    });

    const req = httpMock.expectOne('/api/v1/training/sessions/123');
    expect(req.request.method).toBe('GET');
    req.flush(mockSessionResponse);
  });

  it('should delete a session', () => {
    service.deleteSession('123').subscribe();

    const req = httpMock.expectOne('/api/v1/training/sessions/123');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('should complete a session', () => {
    service.completeSession('123').subscribe();

    const req = httpMock.expectOne('/api/v1/training/sessions/123/complete');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush(null);
  });

  it('should pause a session', () => {
    service.pauseSession('123').subscribe(session => {
      expect(session).toEqual(mockSessionResponse);
    });

    const req = httpMock.expectOne('/api/v1/training/sessions/123/pause');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush(mockSessionResponse);
  });

  it('should resume a session', () => {
    service.resumeSession('123').subscribe(session => {
      expect(session).toEqual(mockSessionResponse);
    });

    const req = httpMock.expectOne('/api/v1/training/sessions/123/resume');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush(mockSessionResponse);
  });

  it('should get sets for a session', () => {
    service.getSets('123').subscribe(sets => {
      expect(sets.length).toBe(1);
      expect(sets[0]).toEqual(mockSetResponse);
    });

    const req = httpMock.expectOne('/api/v1/training/sessions/123/sets');
    expect(req.request.method).toBe('GET');
    req.flush([mockSetResponse]);
  });

  it('should log a set', () => {
    const request: WorkoutSetRequest = {
      sessionExerciseId: 'day-ex-1',
      setNumber: 1,
      repsCompleted: 10,
      weightKg: 100
    };

    service.logSet('123', request).subscribe(set => {
      expect(set).toEqual(mockSetResponse);
    });

    const req = httpMock.expectOne('/api/v1/training/sessions/123/sets');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush(mockSetResponse);
  });

  it('should update a set', () => {
    const request: WorkoutSetRequest = {
      sessionExerciseId: 'day-ex-1',
      setNumber: 1,
      repsCompleted: 12,
      weightKg: 105
    };

    service.updateSet('set-1', request).subscribe(set => {
      expect(set).toEqual(mockSetResponse);
    });

    const req = httpMock.expectOne('/api/v1/training/workout-sets/set-1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(request);
    req.flush(mockSetResponse);
  });

  it('should delete a set', () => {
    service.deleteSet('set-1').subscribe();

    const req = httpMock.expectOne('/api/v1/training/workout-sets/set-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('should sync a session', () => {
    service.syncSession('123').subscribe(session => {
      expect(session).toEqual(mockSessionResponse);
    });

    const req = httpMock.expectOne('/api/v1/training/sessions/123/sync');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush(mockSessionResponse);
  });

  it('should update a session exercise', () => {
    const updateReq = {
      sets: 4,
      reps: 12,
      repsMax: 15,
      isAmrap: false,
      saveToDayTemplate: true
    };

    service.updateSessionExercise('123', 'ex-1', updateReq).subscribe();

    const req = httpMock.expectOne('/api/v1/training/sessions/123/exercises/ex-1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(updateReq);
    req.flush({});
  });

  it('should remove a session exercise with saveToDayTemplate and removeFromOtherDays query parameters', () => {
    service.removeSessionExercise('123', 'ex-1', true).subscribe();

    const req = httpMock.expectOne('/api/v1/training/sessions/123/exercises/ex-1?saveToDayTemplate=true&removeFromOtherDays=false');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('should remove a session exercise with both permanent options enabled', () => {
    service.removeSessionExercise('123', 'ex-1', true, true).subscribe();

    const req = httpMock.expectOne('/api/v1/training/sessions/123/exercises/ex-1?saveToDayTemplate=true&removeFromOtherDays=true');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });

  it('should default saveToDayTemplate and removeFromOtherDays to false', () => {
    service.removeSessionExercise('123', 'ex-1').subscribe();

    const req = httpMock.expectOne('/api/v1/training/sessions/123/exercises/ex-1?saveToDayTemplate=false&removeFromOtherDays=false');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
  });
});

