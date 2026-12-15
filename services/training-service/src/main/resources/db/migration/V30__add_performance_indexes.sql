-- Non-destructive performance indexes for foreign keys and frequent user-scoped queries
CREATE INDEX IF NOT EXISTS idx_week_templates_program_id
    ON training.week_templates (program_id);

CREATE INDEX IF NOT EXISTS idx_day_templates_week_sort
    ON training.day_templates (week_template_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_day_exercises_day_sort
    ON training.day_exercises (day_template_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_day_exercises_exercise_id
    ON training.day_exercises (exercise_id);

CREATE INDEX IF NOT EXISTS idx_session_exercises_session_sort
    ON training.session_exercises (session_id, sort_order);

CREATE INDEX IF NOT EXISTS idx_session_exercises_exercise_id
    ON training.session_exercises (exercise_id);

CREATE INDEX IF NOT EXISTS idx_workout_sets_session_exercise_id
    ON training.workout_sets (session_exercise_id);

CREATE INDEX IF NOT EXISTS idx_workout_sessions_user_performed
    ON training.workout_sessions (user_id, performed_on DESC);

CREATE INDEX IF NOT EXISTS idx_workout_sessions_user_active
    ON training.workout_sessions (user_id)
    WHERE completed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_cardio_logs_user_performed
    ON training.cardio_logs (user_id, performed_on DESC);

CREATE INDEX IF NOT EXISTS idx_exercises_public_active
    ON training.exercises (id)
    WHERE is_public = true AND is_deleted = false;
