package com.trainingapp.training.dto;

import jakarta.validation.constraints.Size;

public record SessionNotesRequest(
        @Size(max = 5000, message = "Notes must not exceed 5000 characters") String notes
) {}
