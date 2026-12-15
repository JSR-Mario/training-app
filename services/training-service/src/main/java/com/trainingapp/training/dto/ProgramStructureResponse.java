package com.trainingapp.training.dto;

import java.util.List;
import java.util.UUID;

/**
 * Aggregated structure of a training program (all day templates across all weeks
 * and distinct exercise IDs) returned in a single request to eliminate frontend waterfalls.
 */
public record ProgramStructureResponse(
        UUID programId,
        List<DayTemplateResponse> days,
        List<UUID> uniqueExerciseIds
) {}
