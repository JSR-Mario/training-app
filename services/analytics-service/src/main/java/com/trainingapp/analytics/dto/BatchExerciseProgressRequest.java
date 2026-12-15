package com.trainingapp.analytics.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;

/** Request body for batch exercise progress retrieval. */
public record BatchExerciseProgressRequest(
        @NotNull(message = "exerciseIds is required")
        @Size(max = 200, message = "Cannot request more than 200 exercises at once")
        List<@NotNull UUID> exerciseIds
) {}
