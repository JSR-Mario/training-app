package com.trainingapp.training.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.util.UUID;

/** Payload for logging or updating a workout set. */
public record WorkoutSetRequest(
    @NotNull(message = "Session exercise ID is required") UUID sessionExerciseId,
    @Min(value = 1, message = "Set number must be at least 1") @Max(value = 100, message = "Set number cannot exceed 100") int setNumber,
    @NotNull(message = "Reps completed is required") @Min(value = 0, message = "Reps completed cannot be negative") @Max(value = 1000, message = "Reps completed cannot exceed 1000") Integer repsCompleted,
    @Min(value = 0, message = "Right reps completed cannot be negative") @Max(value = 1000, message = "Right reps completed cannot exceed 1000") Integer repsCompletedRight,
    @NotNull(message = "Weight is required") @DecimalMin(value = "0.0", message = "Weight cannot be negative") @DecimalMax(value = "9999.99", message = "Weight cannot exceed 9999.99 kg") BigDecimal weightKg
) {}
