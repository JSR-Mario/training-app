package com.trainingapp.analytics.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.NotEmpty;

/** 
 * Event payload received from the training-service when a workout session is completed.
 * It contains the necessary target multipliers within the SetData.
 */
public record SessionCompletedEvent(
    @NotNull UUID sessionId,
    @NotNull UUID userId,
    @NotNull UUID programId,
    @NotNull Integer weekNumber,
    @NotNull UUID dayTemplateId,
    @NotNull LocalDate performedOn,
    @NotEmpty List<@Valid SetData> sets
) {
    public record SetData(
        @NotNull @com.fasterxml.jackson.annotation.JsonProperty("exerciseId") UUID exerciseId,
        @com.fasterxml.jackson.annotation.JsonProperty("repsCompleted") int repsCompleted,
        @com.fasterxml.jackson.annotation.JsonProperty("repsCompletedRight") Integer repsCompletedRight,
        @com.fasterxml.jackson.annotation.JsonProperty("weightKg") java.math.BigDecimal weightKg,
        @com.fasterxml.jackson.annotation.JsonProperty("bodyPartMultipliers") java.util.Map<String, java.math.BigDecimal> bodyPartMultipliers
    ) {}
}
