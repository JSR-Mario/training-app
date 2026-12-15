package com.trainingapp.training.controller;

import com.trainingapp.training.config.UserContext;
import com.trainingapp.training.dto.SessionExerciseReorderRequest;
import com.trainingapp.training.dto.WorkoutSessionRequest;
import com.trainingapp.training.dto.WorkoutSessionResponse;
import com.trainingapp.training.service.WorkoutSessionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** REST endpoints for workout sessions. */
@Validated
@RestController
@RequestMapping("/api/v1/training/sessions")
public class WorkoutSessionController {

    private final WorkoutSessionService sessionService;

    public WorkoutSessionController(WorkoutSessionService sessionService) {
        this.sessionService = sessionService;
    }

    @PostMapping("/resync-analytics")
    public ResponseEntity<Void> resyncAnalytics() {
        org.springframework.security.core.Authentication auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getAuthorities().stream().noneMatch(a -> a.getAuthority().equals("ROLE_ADMIN"))) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
        }
        sessionService.resyncAllAnalytics();
        return ResponseEntity.ok().build();
    }

    @GetMapping
    public List<WorkoutSessionResponse> listByProgramAndWeek(@RequestParam UUID programId, @RequestParam int weekNumber) {
        return sessionService.getSessions(UserContext.getCurrentUserId(), programId, weekNumber);
    }

    @GetMapping("/active")
    public ResponseEntity<WorkoutSessionResponse> getActiveSession() {
        WorkoutSessionResponse active = sessionService.getActiveSession(UserContext.getCurrentUserId());
        if (active == null) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok(active);
    }

    @PostMapping
    public ResponseEntity<WorkoutSessionResponse> startSession(@Valid @RequestBody WorkoutSessionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(sessionService.startSession(UserContext.getCurrentUserId(), request));
    }

    @GetMapping("/{id}")
    public WorkoutSessionResponse findById(@PathVariable UUID id) {
        return sessionService.getSession(id, UserContext.getCurrentUserId());
    }

    @PatchMapping("/{id}/notes")
    public WorkoutSessionResponse updateNotes(@PathVariable UUID id, @Valid @RequestBody com.trainingapp.training.dto.SessionNotesRequest request) {
        return sessionService.updateNotes(id, UserContext.getCurrentUserId(), request);
    }

    @PutMapping("/{id}/ratings/{dayExerciseId}")
    public WorkoutSessionResponse updateRating(@PathVariable UUID id, @PathVariable UUID dayExerciseId, @Valid @RequestBody com.trainingapp.training.dto.SessionRatingRequest request) {
        return sessionService.updateRating(id, UserContext.getCurrentUserId(), dayExerciseId, request);
    }

    @PostMapping("/{id}/sync")
    public WorkoutSessionResponse syncSession(@PathVariable UUID id) {
        return sessionService.syncSessionExercises(id, UserContext.getCurrentUserId());
    }

    @GetMapping("/{id}/exercises")
    public List<com.trainingapp.training.dto.SessionExerciseResponse> getSessionExercises(@PathVariable UUID id) {
        return sessionService.getSessionExercises(id, UserContext.getCurrentUserId());
    }

    @PostMapping("/{id}/exercises")
    public com.trainingapp.training.dto.SessionExerciseResponse addSessionExercise(@PathVariable UUID id, @Valid @RequestBody com.trainingapp.training.dto.SessionExerciseRequest request) {
        return sessionService.addSessionExercise(id, UserContext.getCurrentUserId(), request);
    }

    @PutMapping("/{id}/exercises/{sessionExerciseId}")
    public com.trainingapp.training.dto.SessionExerciseResponse updateSessionExercise(
            @PathVariable UUID id,
            @PathVariable UUID sessionExerciseId,
            @Valid @RequestBody com.trainingapp.training.dto.SessionExerciseUpdateRequest request) {
        return sessionService.updateSessionExercise(id, UserContext.getCurrentUserId(), sessionExerciseId, request);
    }

    @DeleteMapping("/{id}/exercises/{sessionExerciseId}")
    public ResponseEntity<Void> removeSessionExercise(
            @PathVariable UUID id,
            @PathVariable UUID sessionExerciseId,
            @RequestParam(required = false, defaultValue = "false") boolean saveToDayTemplate,
            @RequestParam(required = false, defaultValue = "false") boolean removeFromOtherDays) {
        sessionService.removeSessionExercise(
                id, UserContext.getCurrentUserId(), sessionExerciseId, saveToDayTemplate, removeFromOtherDays);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/exercises/{sessionExerciseId}/replace")
    public com.trainingapp.training.dto.SessionExerciseResponse replaceSessionExercise(
            @PathVariable UUID id, 
            @PathVariable UUID sessionExerciseId, 
            @Valid @RequestBody com.trainingapp.training.dto.SessionExerciseReplaceRequest request) {
        return sessionService.replaceSessionExercise(id, UserContext.getCurrentUserId(), sessionExerciseId, request);
    }

    @PatchMapping("/{id}/exercises/reorder")
    public List<com.trainingapp.training.dto.SessionExerciseResponse> reorderSessionExercises(@PathVariable UUID id, @RequestBody List<@Valid SessionExerciseReorderRequest> requests) {
        return sessionService.reorderSessionExercises(id, UserContext.getCurrentUserId(), requests);
    }

    @DeleteMapping("/{id}/ratings/{dayExerciseId}")
    public WorkoutSessionResponse deleteRating(@PathVariable UUID id, @PathVariable UUID dayExerciseId) {
        return sessionService.deleteRating(id, UserContext.getCurrentUserId(), dayExerciseId);
    }


    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        sessionService.deleteSession(id, UserContext.getCurrentUserId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/pause")
    public WorkoutSessionResponse pauseSession(@PathVariable UUID id) {
        return sessionService.pauseSession(id, UserContext.getCurrentUserId());
    }

    @PostMapping("/{id}/resume")
    public WorkoutSessionResponse resumeSession(@PathVariable UUID id) {
        return sessionService.resumeSession(id, UserContext.getCurrentUserId());
    }

    @PostMapping("/{id}/complete")
    public ResponseEntity<Void> completeSession(@PathVariable UUID id) {
        sessionService.completeSession(id, UserContext.getCurrentUserId());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{id}/uncomplete")
    public ResponseEntity<Void> uncompleteSession(@PathVariable UUID id) {
        sessionService.uncompleteSession(id, UserContext.getCurrentUserId());
        return ResponseEntity.ok().build();
    }

    @GetMapping("/{id}/suggestions")
    public List<com.trainingapp.training.dto.ExerciseSuggestionResponse> getExerciseSuggestions(@PathVariable UUID id) {
        return sessionService.getExerciseSuggestions(id, UserContext.getCurrentUserId());
    }
}
