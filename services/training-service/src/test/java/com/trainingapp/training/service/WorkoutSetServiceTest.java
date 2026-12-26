package com.trainingapp.training.service;

import com.trainingapp.training.domain.SessionExercise;
import com.trainingapp.training.domain.DayTemplate;
import com.trainingapp.training.domain.WorkoutSession;
import com.trainingapp.training.domain.WorkoutSet;
import com.trainingapp.training.dto.WorkoutSetRequest;
import com.trainingapp.training.dto.WorkoutSetResponse;
import com.trainingapp.training.repository.SessionExerciseRepository;
import com.trainingapp.training.repository.WorkoutSessionRepository;
import com.trainingapp.training.repository.WorkoutSetRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WorkoutSetServiceTest {

    @Mock private WorkoutSetRepository setRepository;
    @Mock private WorkoutSessionRepository sessionRepository;
    @Mock private SessionExerciseRepository sessionExerciseRepository;

    @InjectMocks private WorkoutSetService setService;

    private UUID userId;
    private UUID sessionId;
    private UUID sessionExerciseId;
    private WorkoutSession session;
    private SessionExercise sessionExercise;
    private com.trainingapp.training.domain.Exercise exercise;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        sessionId = UUID.randomUUID();
        sessionExerciseId = UUID.randomUUID();

        DayTemplate template = new DayTemplate();
        ReflectionTestUtils.setField(template, "id", UUID.randomUUID());

        session = new WorkoutSession();
        ReflectionTestUtils.setField(session, "id", sessionId);
        session.setUserId(userId);
        session.setDayTemplate(template);

        sessionExercise = new SessionExercise();
        ReflectionTestUtils.setField(sessionExercise, "id", sessionExerciseId);
        sessionExercise.setSession(session);
        
        exercise = new com.trainingapp.training.domain.Exercise();
        ReflectionTestUtils.setField(exercise, "id", UUID.randomUUID());
        exercise.setUnilateral(false);
        sessionExercise.setExercise(exercise);
    }

    @Test
    void logSet_Success() {
        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 1, 10, null, BigDecimal.valueOf(50.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));

        WorkoutSet savedSet = new WorkoutSet();
        ReflectionTestUtils.setField(savedSet, "id", UUID.randomUUID());
        savedSet.setSession(session);
        savedSet.setSessionExercise(sessionExercise);
        savedSet.setSetNumber(1);
        savedSet.setRepsCompleted(10);
        savedSet.setWeightKg(BigDecimal.valueOf(50.5));
        savedSet.setLoggedAt(java.time.Instant.now());

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(savedSet);

        WorkoutSetResponse response = setService.logSet(sessionId, userId, request);

        assertThat(response).isNotNull();
        assertThat(response.repsCompleted()).isEqualTo(10);
        assertThat(response.weightKg()).isEqualTo(BigDecimal.valueOf(50.5));
    }

    @Test
    void logSet_ThrowsBadRequest_WhenSessionCompleted() {
        session.setCompletedAt(java.time.Instant.now());
        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 1, 10, null, BigDecimal.TEN);

        assertThatThrownBy(() -> setService.logSet(sessionId, userId, request))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Cannot log sets for a completed session");
    }

    @Test
    void logSet_ThrowsBadRequest_WhenExerciseNotBelongToDay() {
        // Change session
        WorkoutSession otherSession = new WorkoutSession();
        ReflectionTestUtils.setField(otherSession, "id", UUID.randomUUID());
        sessionExercise.setSession(otherSession);

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 1, 10, null, BigDecimal.TEN);

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));

        assertThatThrownBy(() -> setService.logSet(sessionId, userId, request))
                .isInstanceOf(ResponseStatusException.class)
                .hasMessageContaining("Exercise does not belong to this session");
    }

    @Test
    void logSet_DoesNotMarkNewPr_WhenRepsFewerThanExistingPrAtSameWeight() {
        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 1, 14, null, BigDecimal.valueOf(99.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));

        WorkoutSet savedSet = new WorkoutSet();
        ReflectionTestUtils.setField(savedSet, "id", UUID.randomUUID());
        savedSet.setSession(session);
        savedSet.setSessionExercise(sessionExercise);
        savedSet.setSetNumber(1);
        savedSet.setRepsCompleted(14);
        savedSet.setWeightKg(BigDecimal.valueOf(99.0));

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(savedSet);

        // Existing PR in bucket "11-15" is 99kg x 15 reps
        com.trainingapp.training.dto.ExercisePrProjection existingPr = mock(com.trainingapp.training.dto.ExercisePrProjection.class);
        when(existingPr.getExerciseId()).thenReturn(exercise.getId());
        when(existingPr.getBucket()).thenReturn("11-15");
        when(existingPr.getPrWeight()).thenReturn(BigDecimal.valueOf(99.0));
        when(existingPr.getPrReps()).thenReturn(15);

        when(setRepository.findPersonalRecordsByUserIdExcludingSession(eq(userId), any())).thenReturn(java.util.List.of(existingPr));

        WorkoutSetResponse response = setService.logSet(sessionId, userId, request);

        assertThat(response).isNotNull();
        assertThat(response.isNewPr()).isFalse();
    }

    @Test
    void logSet_ReturnsWarning_WhenRepsBelowTargetRepRange() {
        sessionExercise.setReps(8);
        sessionExercise.setRepsMax(12);
        sessionExercise.setAmrap(false);

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 1, 6, null, BigDecimal.valueOf(100.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));

        WorkoutSet savedSet = new WorkoutSet();
        ReflectionTestUtils.setField(savedSet, "id", UUID.randomUUID());
        savedSet.setSession(session);
        savedSet.setSessionExercise(sessionExercise);
        savedSet.setSetNumber(1);
        savedSet.setRepsCompleted(6);
        savedSet.setWeightKg(BigDecimal.valueOf(100.0));

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(savedSet);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(savedSet));

        WorkoutSetResponse response = setService.logSet(sessionId, userId, request);

        assertThat(response).isNotNull();
        assertThat(response.performanceStatus()).isEqualTo("WARNING");
    }

    @Test
    void logSet_ReturnsWarning_WhenUnilateralRepsBelowTargetRepRange() {
        exercise.setUnilateral(true);
        sessionExercise.setReps(10);
        sessionExercise.setAmrap(false);

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 1, 10, 8, BigDecimal.valueOf(20.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));

        WorkoutSet savedSet = new WorkoutSet();
        ReflectionTestUtils.setField(savedSet, "id", UUID.randomUUID());
        savedSet.setSession(session);
        savedSet.setSessionExercise(sessionExercise);
        savedSet.setSetNumber(1);
        savedSet.setRepsCompleted(10);
        savedSet.setRepsCompletedRight(8);
        savedSet.setWeightKg(BigDecimal.valueOf(20.0));

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(savedSet);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(savedSet));

        WorkoutSetResponse response = setService.logSet(sessionId, userId, request);

        assertThat(response).isNotNull();
        assertThat(response.performanceStatus()).isEqualTo("WARNING");
    }

    @Test
    void logSet_ReturnsGood_WhenExerciseIsAmrapEvenIfRepsBelowTarget() {
        sessionExercise.setReps(10);
        sessionExercise.setAmrap(true);

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 1, 5, null, BigDecimal.valueOf(50.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));

        WorkoutSet savedSet = new WorkoutSet();
        ReflectionTestUtils.setField(savedSet, "id", UUID.randomUUID());
        savedSet.setSession(session);
        savedSet.setSessionExercise(sessionExercise);
        savedSet.setSetNumber(1);
        savedSet.setRepsCompleted(5);
        savedSet.setWeightKg(BigDecimal.valueOf(50.0));

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(savedSet);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(savedSet));

        WorkoutSetResponse response = setService.logSet(sessionId, userId, request);

        assertThat(response).isNotNull();
        assertThat(response.performanceStatus()).isEqualTo("GOOD");
    }

    @Test
    void logSet_ReturnsCritical_WhenPerformanceDropsBelow70Percent() {
        sessionExercise.setReps(8);
        sessionExercise.setAmrap(false);

        WorkoutSet previousSet = new WorkoutSet();
        ReflectionTestUtils.setField(previousSet, "id", UUID.randomUUID());
        previousSet.setSession(session);
        previousSet.setSessionExercise(sessionExercise);
        previousSet.setSetNumber(1);
        previousSet.setRepsCompleted(10);
        previousSet.setWeightKg(BigDecimal.valueOf(100.0)); // perf = 1000

        WorkoutSet currentSet = new WorkoutSet();
        ReflectionTestUtils.setField(currentSet, "id", UUID.randomUUID());
        currentSet.setSession(session);
        currentSet.setSessionExercise(sessionExercise);
        currentSet.setSetNumber(2);
        currentSet.setRepsCompleted(6);
        currentSet.setWeightKg(BigDecimal.valueOf(100.0)); // perf = 600 (ratio 0.60 < 0.70)

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 2, 6, null, BigDecimal.valueOf(100.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));
        when(setRepository.save(any(WorkoutSet.class))).thenReturn(currentSet);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(previousSet, currentSet));

        WorkoutSetResponse response = setService.logSet(sessionId, userId, request);

        assertThat(response).isNotNull();
        assertThat(response.performanceStatus()).isEqualTo("CRITICAL");
    }

    @Test
    void logSet_ReturnsGood_WhenRepsAndPerformanceMeetTarget() {
        sessionExercise.setReps(8);
        sessionExercise.setRepsMax(12);
        sessionExercise.setAmrap(false);

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 1, 10, null, BigDecimal.valueOf(80.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));

        WorkoutSet savedSet = new WorkoutSet();
        ReflectionTestUtils.setField(savedSet, "id", UUID.randomUUID());
        savedSet.setSession(session);
        savedSet.setSessionExercise(sessionExercise);
        savedSet.setSetNumber(1);
        savedSet.setRepsCompleted(10);
        savedSet.setWeightKg(BigDecimal.valueOf(80.0));

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(savedSet);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(savedSet));

        WorkoutSetResponse response = setService.logSet(sessionId, userId, request);

        assertThat(response).isNotNull();
        assertThat(response.performanceStatus()).isEqualTo("GOOD");
    }

    @Test
    void logSet_UnilateralPr_EvaluatesLimitingSideForPrBucket() {
        exercise.setUnilateral(true);

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 1, 20, 15, BigDecimal.valueOf(80.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));

        WorkoutSet savedSet = new WorkoutSet();
        ReflectionTestUtils.setField(savedSet, "id", UUID.randomUUID());
        savedSet.setSession(session);
        savedSet.setSessionExercise(sessionExercise);
        savedSet.setSetNumber(1);
        savedSet.setRepsCompleted(20);
        savedSet.setRepsCompletedRight(15);
        savedSet.setWeightKg(BigDecimal.valueOf(80.0));

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(savedSet);

        // Existing PR in bucket "11-15" is 80kg x 15 reps
        com.trainingapp.training.dto.ExercisePrProjection existingPr = mock(com.trainingapp.training.dto.ExercisePrProjection.class);
        when(existingPr.getExerciseId()).thenReturn(exercise.getId());
        when(existingPr.getBucket()).thenReturn("11-15");
        when(existingPr.getPrWeight()).thenReturn(BigDecimal.valueOf(80.0));
        when(existingPr.getPrReps()).thenReturn(15);

        when(setRepository.findPersonalRecordsByUserIdExcludingSession(eq(userId), any())).thenReturn(java.util.List.of(existingPr));

        WorkoutSetResponse response = setService.logSet(sessionId, userId, request);

        assertThat(response).isNotNull();
        // Limiting side is 15 reps, which matches existing 80kg x 15 reps in bucket 11-15, so isNewPr is false
        assertThat(response.isNewPr()).isFalse();
    }

    private WorkoutSet buildSet(WorkoutSession targetSession, SessionExercise targetExercise, int setNumber, int reps, double weightKg) {
        WorkoutSet ws = new WorkoutSet();
        ReflectionTestUtils.setField(ws, "id", UUID.randomUUID());
        ws.setSession(targetSession);
        ws.setSessionExercise(targetExercise);
        ws.setSetNumber(setNumber);
        ws.setRepsCompleted(reps);
        ws.setWeightKg(BigDecimal.valueOf(weightKg));
        ws.setLoggedAt(java.time.Instant.now());
        return ws;
    }

    @Test
    void logSet_ReturnsSuspiciousAndSuppressesPr_WhenWeightSpikesOver60PercentOnSet2() {
        sessionExercise.setReps(8);
        sessionExercise.setRepsMax(12);
        sessionExercise.setAmrap(false);

        WorkoutSet set1 = buildSet(session, sessionExercise, 1, 10, 20.0);
        WorkoutSet set2 = buildSet(session, sessionExercise, 2, 10, 200.0);

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 2, 10, null, BigDecimal.valueOf(200.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));
        when(setRepository.save(any(WorkoutSet.class))).thenReturn(set2);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(set1, set2));

        WorkoutSetResponse logged = setService.logSet(sessionId, userId, request);

        assertThat(logged.performanceStatus()).isEqualTo("SUSPICIOUS");
        assertThat(logged.isNewPr()).isFalse();

        java.util.List<WorkoutSetResponse> sessionSets = setService.getSetsForSession(sessionId, userId);
        assertThat(sessionSets).hasSize(2);
        assertThat(sessionSets.get(0).performanceStatus()).isEqualTo("GOOD");
        assertThat(sessionSets.get(1).performanceStatus()).isEqualTo("SUSPICIOUS");
        assertThat(sessionSets.get(1).isNewPr()).isFalse();
    }

    @Test
    void logSet_ReturnsSuspiciousOnSet1_WhenHistoricalReferenceDiffersOver60Percent() {
        sessionExercise.setReps(8);
        sessionExercise.setRepsMax(12);
        sessionExercise.setAmrap(false);

        WorkoutSession prevSession = new WorkoutSession();
        ReflectionTestUtils.setField(prevSession, "id", UUID.randomUUID());
        prevSession.setUserId(userId);
        prevSession.setCompletedAt(java.time.Instant.now().minusSeconds(86400));

        SessionExercise prevSe = new SessionExercise();
        ReflectionTestUtils.setField(prevSe, "id", UUID.randomUUID());
        prevSe.setSession(prevSession);
        prevSe.setExercise(exercise);

        WorkoutSet historicalSet = buildSet(prevSession, prevSe, 1, 10, 20.0);
        WorkoutSet typoSet1 = buildSet(session, sessionExercise, 1, 10, 200.0);
        WorkoutSet normalSet2 = buildSet(session, sessionExercise, 2, 10, 20.0);

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 1, 10, null, BigDecimal.valueOf(200.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));
        when(setRepository.save(any(WorkoutSet.class))).thenReturn(typoSet1);
        when(setRepository.findCompletedSetsForExerciseExcludingSession(exercise.getId(), userId, sessionId))
            .thenReturn(java.util.List.of(historicalSet));
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId))
            .thenReturn(java.util.List.of(typoSet1));

        WorkoutSetResponse set1Response = setService.logSet(sessionId, userId, request);
        assertThat(set1Response.performanceStatus()).isEqualTo("SUSPICIOUS");
        assertThat(set1Response.isNewPr()).isFalse();

        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId))
            .thenReturn(java.util.List.of(typoSet1, normalSet2));

        java.util.List<WorkoutSetResponse> allResponses = setService.getSetsForSession(sessionId, userId);
        assertThat(allResponses).hasSize(2);
        assertThat(allResponses.get(0).performanceStatus()).isEqualTo("SUSPICIOUS");
        assertThat(allResponses.get(0).isNewPr()).isFalse();
        assertThat(allResponses.get(1).performanceStatus()).isEqualTo("GOOD");
    }

    @Test
    void logSet_ReturnsSuspiciousInsteadOfCritical_WhenWeightDropsOver60Percent() {
        sessionExercise.setReps(8);
        sessionExercise.setRepsMax(12);
        sessionExercise.setAmrap(false);

        WorkoutSet set1 = buildSet(session, sessionExercise, 1, 10, 20.0);
        WorkoutSet set2 = buildSet(session, sessionExercise, 2, 10, 2.0);

        WorkoutSetRequest request = new WorkoutSetRequest(sessionExerciseId, 2, 10, null, BigDecimal.valueOf(2.0));

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));
        when(setRepository.save(any(WorkoutSet.class))).thenReturn(set2);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(set1, set2));

        WorkoutSetResponse response = setService.logSet(sessionId, userId, request);

        assertThat(response.performanceStatus()).isEqualTo("SUSPICIOUS");
        assertThat(response.isNewPr()).isFalse();
    }

    @Test
    void getSetsForSession_ReturnsGoodForBothSets_WhenTwoConsistentSetsConfirmLargeJumpOverHistory() {
        sessionExercise.setReps(8);
        sessionExercise.setRepsMax(12);
        sessionExercise.setAmrap(false);

        WorkoutSession prevSession = new WorkoutSession();
        ReflectionTestUtils.setField(prevSession, "id", UUID.randomUUID());
        prevSession.setUserId(userId);
        prevSession.setCompletedAt(java.time.Instant.now().minusSeconds(86400));

        SessionExercise prevSe = new SessionExercise();
        ReflectionTestUtils.setField(prevSe, "id", UUID.randomUUID());
        prevSe.setSession(prevSession);
        prevSe.setExercise(exercise);

        WorkoutSet historicalSet = buildSet(prevSession, prevSe, 1, 10, 10.0);
        WorkoutSet set1 = buildSet(session, sessionExercise, 1, 10, 20.0);
        WorkoutSet set2 = buildSet(session, sessionExercise, 2, 10, 20.0);

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(setRepository.findCompletedSetsForExerciseExcludingSession(exercise.getId(), userId, sessionId))
            .thenReturn(java.util.List.of(historicalSet));
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(set1, set2));

        java.util.List<WorkoutSetResponse> responses = setService.getSetsForSession(sessionId, userId);

        assertThat(responses).hasSize(2);
        assertThat(responses.get(0).performanceStatus()).isEqualTo("GOOD");
        assertThat(responses.get(1).performanceStatus()).isEqualTo("GOOD");
    }

    @Test
    void getSetsForSession_FlagsOnlyOutlierInThreeSetSession_WithoutCollateralPerfDrop() {
        sessionExercise.setReps(8);
        sessionExercise.setRepsMax(12);
        sessionExercise.setAmrap(false);

        WorkoutSet set1 = buildSet(session, sessionExercise, 1, 10, 20.0);
        WorkoutSet set2 = buildSet(session, sessionExercise, 2, 10, 200.0);
        WorkoutSet set3 = buildSet(session, sessionExercise, 3, 9, 20.0);

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(set1, set2, set3));

        java.util.List<WorkoutSetResponse> responses = setService.getSetsForSession(sessionId, userId);

        assertThat(responses).hasSize(3);
        assertThat(responses.get(0).performanceStatus()).isEqualTo("GOOD");
        assertThat(responses.get(1).performanceStatus()).isEqualTo("SUSPICIOUS");
        assertThat(responses.get(1).isNewPr()).isFalse();
        assertThat(responses.get(2).performanceStatus()).isEqualTo("GOOD");
    }

    @Test
    void logSet_ReturnsGoodOnSet1_WhenSameDayTemplateMatchesDespiteRecentLowerVolumeOtherDay() {
        sessionExercise.setReps(10);
        sessionExercise.setRepsMax(20);
        sessionExercise.setAmrap(false);

        DayTemplate otherTemplate = new DayTemplate();
        ReflectionTestUtils.setField(otherTemplate, "id", UUID.randomUUID());

        WorkoutSession otherDaySession = new WorkoutSession();
        ReflectionTestUtils.setField(otherDaySession, "id", UUID.randomUUID());
        otherDaySession.setUserId(userId);
        otherDaySession.setDayTemplate(otherTemplate);
        otherDaySession.setCompletedAt(java.time.Instant.now().minusSeconds(86400));

        SessionExercise otherDaySe = new SessionExercise();
        ReflectionTestUtils.setField(otherDaySe, "id", UUID.randomUUID());
        otherDaySe.setSession(otherDaySession);
        otherDaySe.setExercise(exercise);
        otherDaySe.setReps(8);
        otherDaySe.setRepsMax(12);

        WorkoutSession sameDaySession = new WorkoutSession();
        ReflectionTestUtils.setField(sameDaySession, "id", UUID.randomUUID());
        sameDaySession.setUserId(userId);
        sameDaySession.setDayTemplate(session.getDayTemplate());
        sameDaySession.setCompletedAt(java.time.Instant.now().minusSeconds(86400 * 5L));

        SessionExercise sameDaySe = new SessionExercise();
        ReflectionTestUtils.setField(sameDaySe, "id", UUID.randomUUID());
        sameDaySe.setSession(sameDaySession);
        sameDaySe.setExercise(exercise);
        sameDaySe.setReps(10);
        sameDaySe.setRepsMax(20);

        WorkoutSet otherDaySet = buildSet(otherDaySession, otherDaySe, 1, 11, 186.8);
        WorkoutSet sameDaySet = buildSet(sameDaySession, sameDaySe, 1, 19, 177.0);
        WorkoutSet currentSet = buildSet(session, sessionExercise, 1, 19, 177.0);
        WorkoutSet overrunSet = buildSet(session, sessionExercise, 1, 22, 177.0);

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));
        when(setRepository.findCompletedSetsForExerciseExcludingSession(exercise.getId(), userId, sessionId))
            .thenReturn(java.util.List.of(otherDaySet, sameDaySet));

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(currentSet);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(currentSet));

        WorkoutSetResponse response = setService.logSet(
            sessionId, userId, new WorkoutSetRequest(sessionExerciseId, 1, 19, null, BigDecimal.valueOf(177.0))
        );
        assertThat(response.performanceStatus()).isEqualTo("GOOD");

        // 177 x 22 exceeds maxReps (20), so this also proves Priority 1 picked sameDaySet (3363) instead of otherDaySet (2054.8)
        when(setRepository.save(any(WorkoutSet.class))).thenReturn(overrunSet);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(overrunSet));

        WorkoutSetResponse overrunResponse = setService.logSet(
            sessionId, userId, new WorkoutSetRequest(sessionExerciseId, 1, 22, null, BigDecimal.valueOf(177.0))
        );
        assertThat(overrunResponse.performanceStatus()).isEqualTo("GOOD");
    }

    @Test
    void logSet_ReturnsGoodOnSet1_WhenDifferentDayTemplateMatchesProgrammedRepRange() {
        sessionExercise.setReps(10);
        sessionExercise.setRepsMax(20);
        sessionExercise.setAmrap(false);

        DayTemplate pull1Template = new DayTemplate();
        ReflectionTestUtils.setField(pull1Template, "id", UUID.randomUUID());
        WorkoutSession pull1Session = new WorkoutSession();
        ReflectionTestUtils.setField(pull1Session, "id", UUID.randomUUID());
        pull1Session.setUserId(userId);
        pull1Session.setDayTemplate(pull1Template);
        pull1Session.setCompletedAt(java.time.Instant.now().minusSeconds(86400));

        SessionExercise pull1Se = new SessionExercise();
        ReflectionTestUtils.setField(pull1Se, "id", UUID.randomUUID());
        pull1Se.setSession(pull1Session);
        pull1Se.setExercise(exercise);
        pull1Se.setReps(8);
        pull1Se.setRepsMax(12);

        DayTemplate pull2Template = new DayTemplate();
        ReflectionTestUtils.setField(pull2Template, "id", UUID.randomUUID());
        WorkoutSession pull2Session = new WorkoutSession();
        ReflectionTestUtils.setField(pull2Session, "id", UUID.randomUUID());
        pull2Session.setUserId(userId);
        pull2Session.setDayTemplate(pull2Template);
        pull2Session.setCompletedAt(java.time.Instant.now().minusSeconds(86400 * 3L));

        SessionExercise pull2Se = new SessionExercise();
        ReflectionTestUtils.setField(pull2Se, "id", UUID.randomUUID());
        pull2Se.setSession(pull2Session);
        pull2Se.setExercise(exercise);
        pull2Se.setReps(10);
        pull2Se.setRepsMax(20);

        WorkoutSet pull1Set = buildSet(pull1Session, pull1Se, 1, 11, 186.8);
        WorkoutSet pull2Set = buildSet(pull2Session, pull2Se, 1, 19, 177.0);
        // 177 x 22 exceeds maxReps (20), so it would be SUSPICIOUS against pull1Set (2054.8) but GOOD against pull2Set (3363.0)
        WorkoutSet currentSet = buildSet(session, sessionExercise, 1, 22, 177.0);

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));
        when(setRepository.save(any(WorkoutSet.class))).thenReturn(currentSet);
        when(setRepository.findCompletedSetsForExerciseExcludingSession(exercise.getId(), userId, sessionId))
            .thenReturn(java.util.List.of(pull1Set, pull2Set));
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(currentSet));

        WorkoutSetResponse response = setService.logSet(
            sessionId, userId, new WorkoutSetRequest(sessionExerciseId, 1, 22, null, BigDecimal.valueOf(177.0))
        );
        assertThat(response.performanceStatus()).isEqualTo("GOOD");
    }

    @Test
    void logSet_ReturnsGood_WhenRepsProgressAcrossWideTargetRangeAtSameWeight_AndFlagsActualRepTypo() {
        sessionExercise.setReps(10);
        sessionExercise.setRepsMax(20);
        sessionExercise.setAmrap(false);

        WorkoutSession prevSession = new WorkoutSession();
        ReflectionTestUtils.setField(prevSession, "id", UUID.randomUUID());
        prevSession.setUserId(userId);
        prevSession.setDayTemplate(session.getDayTemplate());
        prevSession.setCompletedAt(java.time.Instant.now().minusSeconds(86400 * 7L));

        SessionExercise prevSe = new SessionExercise();
        ReflectionTestUtils.setField(prevSe, "id", UUID.randomUUID());
        prevSe.setSession(prevSession);
        prevSe.setExercise(exercise);
        prevSe.setReps(10);
        prevSe.setRepsMax(20);

        WorkoutSet historicalSet = buildSet(prevSession, prevSe, 1, 11, 177.0);
        WorkoutSet validProgressSet = buildSet(session, sessionExercise, 1, 19, 177.0);
        WorkoutSet repTypoSet = buildSet(session, sessionExercise, 1, 35, 177.0);

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));
        when(setRepository.findCompletedSetsForExerciseExcludingSession(exercise.getId(), userId, sessionId))
            .thenReturn(java.util.List.of(historicalSet));

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(validProgressSet);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(validProgressSet));

        WorkoutSetResponse validResponse = setService.logSet(
            sessionId, userId, new WorkoutSetRequest(sessionExerciseId, 1, 19, null, BigDecimal.valueOf(177.0))
        );
        assertThat(validResponse.performanceStatus()).isEqualTo("GOOD");

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(repTypoSet);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId)).thenReturn(java.util.List.of(repTypoSet));

        WorkoutSetResponse typoResponse = setService.logSet(
            sessionId, userId, new WorkoutSetRequest(sessionExerciseId, 1, 35, null, BigDecimal.valueOf(177.0))
        );
        assertThat(typoResponse.performanceStatus()).isEqualTo("SUSPICIOUS");
        assertThat(typoResponse.isNewPr()).isFalse();
    }

    @Test
    void logSet_UnilateralWithNullRightReps_TreatsRightSideEqualToLeft_AndFlagsOneSidedTypo() {
        exercise.setUnilateral(true);
        sessionExercise.setReps(10);
        sessionExercise.setRepsMax(20);
        sessionExercise.setAmrap(false);

        WorkoutSet set1 = buildSet(session, sessionExercise, 1, 19, 20.0);
        set1.setRepsCompletedRight(19);

        WorkoutSet set2NullRight = buildSet(session, sessionExercise, 2, 19, 20.0);
        set2NullRight.setRepsCompletedRight(null);

        WorkoutSet set2TypoRight = buildSet(session, sessionExercise, 2, 19, 20.0);
        set2TypoRight.setRepsCompletedRight(190);

        when(sessionRepository.findByIdAndUserId(sessionId, userId)).thenReturn(Optional.of(session));
        when(sessionExerciseRepository.findById(sessionExerciseId)).thenReturn(Optional.of(sessionExercise));

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(set2NullRight);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId))
            .thenReturn(java.util.List.of(set1, set2NullRight));

        WorkoutSetResponse nullRightResponse = setService.logSet(
            sessionId, userId, new WorkoutSetRequest(sessionExerciseId, 2, 19, null, BigDecimal.valueOf(20.0))
        );
        assertThat(nullRightResponse.performanceStatus()).isEqualTo("GOOD");

        when(setRepository.save(any(WorkoutSet.class))).thenReturn(set2TypoRight);
        when(setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId))
            .thenReturn(java.util.List.of(set1, set2TypoRight));

        WorkoutSetResponse typoRightResponse = setService.logSet(
            sessionId, userId, new WorkoutSetRequest(sessionExerciseId, 2, 19, 190, BigDecimal.valueOf(20.0))
        );
        assertThat(typoRightResponse.performanceStatus()).isEqualTo("SUSPICIOUS");
        assertThat(typoRightResponse.isNewPr()).isFalse();
    }
}
