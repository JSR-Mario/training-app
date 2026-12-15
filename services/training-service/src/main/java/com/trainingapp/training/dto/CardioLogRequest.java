package com.trainingapp.training.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.LocalDate;

public record CardioLogRequest(
    @NotNull(message = "Duration is required")
    @Min(value = 1, message = "Duration must be at least 1 minute")
    @Max(value = 1440, message = "Duration cannot exceed 1440 minutes")
    Integer durationMinutes,

    @Size(max = 100, message = "Cardio type must not exceed 100 characters")
    String cardioType,

    @DecimalMin(value = "0.01", message = "Distance must be greater than 0")
    @DecimalMax(value = "9999.99", message = "Distance cannot exceed 9999.99 km")
    BigDecimal distanceKm,

    @NotNull(message = "Date is required")
    LocalDate performedOn
) {}
