export const BODY_PARTS_HIERARCHY = {
  'Upper Body': {
    'Chest': ['UPPER_CHEST', 'MID_CHEST', 'LOWER_CHEST'],
    'Back': ['LATS', 'MID_BACK', 'LOWER_BACK'],
    'Shoulders': ['FRONT_DELTS', 'LATERAL_DELTS', 'REAR_DELTS'],
    'Arms': ['BICEPS', 'TRICEPS', 'FOREARMS'],
    'Traps': ['TRAPS'],
    'Core': ['CORE']
  },
  'Lower Body': {
    'Quads': ['QUADS'],
    'Hamstrings': ['HAMSTRINGS'],
    'Glutes': ['GLUTES'],
    'Calves': ['CALVES'],
    'Adductors': ['ADDUCTORS']
  }
} as const;

export const BODY_PARTS = Object.values(BODY_PARTS_HIERARCHY)
  .flatMap(category => Object.values(category).flat());

export type BodyPart = typeof BODY_PARTS[number];

export function getBodyPartPath(bodyPart: BodyPart): { category: string, group: string } | null {
  for (const [category, groups] of Object.entries(BODY_PARTS_HIERARCHY)) {
    for (const [group, parts] of Object.entries(groups)) {
      if ((parts as readonly string[]).includes(bodyPart)) {
        return { category, group };
      }
    }
  }
  return null;
}

export interface ExerciseTarget {
  id?: string;
  bodyPart: BodyPart;
  targetValue: number;
}



export interface Exercise {
  id: string;
  userId: string;
  name: string;
  equipmentBrand?: string;
  unilateral: boolean;
  spinalLoading: boolean;
  isBodyweight: boolean;
  isPublic: boolean;
  targets: ExerciseTarget[];
  averageRating?: number;
  personalRecords?: {
    weightKg: number;
    reps: number;
    bucket: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface DayExercise {
  id: string;
  exerciseId: string;
  exerciseName?: string;
  equipmentBrand?: string;
  isPublic?: boolean;
  sets?: number;
  reps?: number;
  repsMax?: number;
  sortOrder: number;
  isAmrap?: boolean;
  unilateral?: boolean;
  isBodyweight?: boolean;
}

export interface DayTemplate {
  id: string;
  weekTemplateId: string;
  name: string;
  exercises: DayExercise[];
}

export interface BodyWeightEntry {
  id?: string;
  date: string; // YYYY-MM-DD
  weightKg: number;
}

export interface WeekTemplate {
  id: string;
  programId: string;
  name: string;
  days: DayTemplate[];
}

export type ProgramGoal = 'CUT' | 'BULK' | 'MAINTENANCE';

export interface TrainingProgram {
  id: string;
  userId: string;
  name: string;
  description?: string;
  durationWeeks: number;
  isActive: boolean;
  currentWeek: number;
  goal: ProgramGoal;
  isPublic?: boolean;
  sourceProgramId?: string;
  averageRating?: number;
  ratingsCount?: number;
  userRating?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface WorkoutSessionRequest {
  dayTemplateId: string;
  performedOn: string;
  weekNumber: number;
}

export interface SessionRatingResponse {
  id: string;
  dayExerciseId: string;
  rating: number;
}

export interface WorkoutSessionResponse {
  id: string;
  dayTemplateId: string;
  dayTemplateName: string;
  performedOn: string;
  weekNumber: number;
  startedAt: string | null;
  completedAt: string | null;
  lastResumedAt?: string | null;
  pausedAt?: string | null;
  durationSeconds?: number;
  notes?: string;
  previousNotes?: string;
  ratings?: SessionRatingResponse[];
}

export interface SessionExerciseResponse {
  id: string;
  sessionId: string;
  exercise: Exercise;
  sets?: number;
  reps?: number;
  repsMax?: number;
  sortOrder: number;
  isAmrap?: boolean;
}

export interface SessionExerciseRequest {
  exerciseId: string;
  sets?: number;
  reps?: number;
  repsMax?: number;
  isAmrap?: boolean;
  saveToDayTemplate?: boolean;
}

export interface SessionExerciseReplaceRequest {
  newExerciseId: string;
  sets?: number;
  reps?: number;
  repsMax?: number;
  isAmrap?: boolean;
  saveToDayTemplate?: boolean;
}

export interface SessionExerciseReorderRequest {
  id: string;
  sortOrder: number;
}

export interface SessionExerciseUpdateRequest {
  sets?: number;
  reps?: number;
  repsMax?: number;
  isAmrap?: boolean;
  saveToDayTemplate?: boolean;
}

export interface WorkoutSetRequest {
  sessionExerciseId: string;
  setNumber: number;
  repsCompleted?: number;
  repsCompletedRight?: number;
  weightKg?: number;
}

export type SetPerformanceStatus = 'GOOD' | 'WARNING' | 'CRITICAL' | 'WARMUP' | 'SUSPICIOUS';

export interface WorkoutSetResponse {
  id: string;
  sessionId: string;
  sessionExerciseId: string;
  setNumber: number;
  repsCompleted?: number;
  repsCompletedRight?: number;
  weightKg?: number;
  loggedAt: string;
  performanceStatus?: SetPerformanceStatus;
  isNewPr?: boolean;
  previousPrWeight?: number;
  previousPrReps?: number;
}

export interface ActivitySummary {
  date: string;
  intensity: number;
}

export interface DashboardSummaryResponse {
  activeGoal?: ProgramGoal;
  cardio: {
    sessionsThisWeek: number;
    minutesThisWeek: number;
    minutesPercentageChange: number;
  };
  weights: {
    sessionsThisWeek: number;
    volumeThisWeekKg: number;
    volumePercentageChange: number;
  };
  bodyWeight: {
    currentWeightKg: number;
    percentageChange: number;
    absoluteChangeKg: number;
    timeframeLabel: string;
  };
  activityCalendar: ActivitySummary[];
  streak: {
    currentStreak: number;
    longestStreak: number;
  };
  experience: {
    totalXp: number;
    level: number;
    currentLevelXp: number;
    nextLevelXp: number;
  };
}

export interface PreviousSetSuggestion {
  setNumber: number;
  weightKg?: number;
  reps?: number;
  repsRight?: number;
}

export interface ExerciseSuggestionResponse {
  dayExerciseId: string;
  exerciseId: string;
  suggestedWeightKg?: number;
  suggestedReps?: number;
  hadFatigueLastWeek?: boolean;
  suggestAddWeight?: boolean;
  previousSets?: PreviousSetSuggestion[];
  repRangeChanged?: boolean;
}

export interface ExerciseHistoryResponse {
  setId: string;
  performedOn: string;
  repsCompleted?: number;
  weightKg?: number;
}

export interface CardioLogRequest {
  durationMinutes: number;
  cardioType?: string;
  distanceKm?: number | null;
  performedOn: string;
}

export interface CardioLogResponse {
  id: string;
  durationMinutes: number;
  cardioType?: string;
  distanceKm?: number | null;
  performedOn: string;
  createdAt: string;
}

export interface ProgramRequest {
  name: string;
  durationWeeks: number;
  startDate: string | null;
  isActive: boolean;
  goal: ProgramGoal;
  currentWeek?: number;
}