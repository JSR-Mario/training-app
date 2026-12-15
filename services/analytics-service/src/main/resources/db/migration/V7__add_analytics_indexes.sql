-- Non-destructive performance indexes for day-volume aggregation and session deletion
CREATE INDEX IF NOT EXISTS idx_exercise_progress_user_day_template
    ON analytics.exercise_progress (user_id, day_template_id)
    WHERE session_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_exercise_progress_user_session
    ON analytics.exercise_progress (user_id, session_id);
