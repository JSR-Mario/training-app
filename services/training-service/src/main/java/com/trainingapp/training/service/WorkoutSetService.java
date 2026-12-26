package com.trainingapp.training.service;

import com.trainingapp.training.domain.SessionExercise;
import com.trainingapp.training.domain.WorkoutSession;
import com.trainingapp.training.domain.WorkoutSet;
import com.trainingapp.training.dto.WorkoutSetRequest;
import com.trainingapp.training.dto.WorkoutSetResponse;
import com.trainingapp.training.repository.SessionExerciseRepository;
import com.trainingapp.training.repository.WorkoutSessionRepository;
import com.trainingapp.training.repository.WorkoutSetRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

/** Service for managing workout sets within a session. */
@Service
@Transactional(readOnly = true)
public class WorkoutSetService {

    private static final double OUTLIER_LOW_RATIO = 0.40;
    private static final double OUTLIER_HIGH_RATIO = 1.60;
    private static final double EPSILON = 1e-9;

    private final WorkoutSetRepository setRepository;
    private final WorkoutSessionRepository sessionRepository;
    private final SessionExerciseRepository sessionExerciseRepository;
    private final WorkoutSessionService workoutSessionService;

    public WorkoutSetService(WorkoutSetRepository setRepository,
                             WorkoutSessionRepository sessionRepository,
                             SessionExerciseRepository sessionExerciseRepository,
                             WorkoutSessionService workoutSessionService) {
        this.setRepository = setRepository;
        this.sessionRepository = sessionRepository;
        this.sessionExerciseRepository = sessionExerciseRepository;
        this.workoutSessionService = workoutSessionService;
    }

    @Transactional
    public WorkoutSetResponse logSet(UUID sessionId, UUID userId, WorkoutSetRequest request) {
        WorkoutSession session = sessionRepository.findByIdAndUserId(sessionId, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workout session not found"));

        if (session.getCompletedAt() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot log sets for a completed session");
        }

        SessionExercise sessionExercise = sessionExerciseRepository.findById(request.sessionExerciseId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session exercise not found"));

        if (!sessionExercise.getSession().getId().equals(session.getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Exercise does not belong to this session");
        }

        WorkoutSet set = new WorkoutSet();
        set.setSession(session);
        set.setSessionExercise(sessionExercise);
        set.setSetNumber(request.setNumber());
        set.setRepsCompleted(request.repsCompleted());
        set.setRepsCompletedRight(sessionExercise.getExercise().isUnilateral() ? request.repsCompletedRight() : null);
        set.setWeightKg(request.weightKg());

        WorkoutSet saved = setRepository.save(set);

        List<WorkoutSet> allSets = setRepository.findBySessionIdOrderByLoggedAtAsc(session.getId());
        ExerciseBaseline baseline = buildExerciseBaseline(allSets, sessionExercise, session.getUserId(), session.getId());

        return mapToResponse(saved, baseline, session.getUserId());
    }

    @Transactional(readOnly = true)
    public List<WorkoutSetResponse> getSetsForSession(UUID sessionId, UUID userId) {
        // Validate session ownership
        sessionRepository.findByIdAndUserId(sessionId, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workout session not found"));

        List<WorkoutSet> allSets = setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId);
        List<com.trainingapp.training.dto.ExercisePrProjection> prs = allSets.isEmpty()
            ? List.of()
            : setRepository.findPersonalRecordsByUserIdExcludingSession(userId, sessionId);
        Map<UUID, ExerciseBaseline> baselines = new HashMap<>();
        return allSets.stream()
            .map(set -> {
                SessionExercise se = set.getSessionExercise();
                ExerciseBaseline baseline = baselines.computeIfAbsent(
                    se.getId(),
                    id -> buildExerciseBaseline(allSets, se, userId, sessionId)
                );
                return mapToResponse(set, baseline, prs);
            })
            .collect(Collectors.toList());
    }

    @Transactional
    public WorkoutSetResponse updateSet(UUID setId, UUID userId, WorkoutSetRequest request) {
        WorkoutSet set = setRepository.findByIdAndUserId(setId, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workout set not found"));

        if (set.getSession().getCompletedAt() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot update sets in a completed session");
        }

        SessionExercise sessionExercise = sessionExerciseRepository.findById(request.sessionExerciseId())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Session exercise not found"));

        if (!sessionExercise.getSession().getId().equals(set.getSession().getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Exercise does not belong to this session");
        }

        set.setSessionExercise(sessionExercise);
        set.setSetNumber(request.setNumber());
        set.setRepsCompleted(request.repsCompleted());
        set.setRepsCompletedRight(sessionExercise.getExercise().isUnilateral() ? request.repsCompletedRight() : null);
        set.setWeightKg(request.weightKg());
        WorkoutSet saved = setRepository.save(set);

        UUID sessionId = set.getSession().getId();
        List<WorkoutSet> allSets = setRepository.findBySessionIdOrderByLoggedAtAsc(sessionId);
        ExerciseBaseline baseline = buildExerciseBaseline(allSets, sessionExercise, userId, sessionId);

        return mapToResponse(saved, baseline, userId);
    }

    @Transactional
    public void deleteSet(UUID setId, UUID userId) {
        WorkoutSet set = setRepository.findByIdAndUserId(setId, userId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Workout set not found"));

        if (set.getSession().getCompletedAt() != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cannot delete sets from a completed session");
        }

        setRepository.delete(set);
    }

    private record HistoricalReference(double maxPerf, double maxWeight, double maxReps) {}

    private record ExerciseBaseline(
        double sessionNormalMaxPerf,
        double outlierRefPerf,
        double outlierRefWeight,
        double outlierRefReps,
        boolean hasPositiveWeight
    ) {}

    private boolean isUnilateralSet(WorkoutSet s) {
        return s.getSessionExercise() != null
            && s.getSessionExercise().getExercise() != null
            && s.getSessionExercise().getExercise().isUnilateral();
    }

    private int getTotalReps(WorkoutSet s) {
        if (s.getRepsCompleted() == null) return 0;
        if (isUnilateralSet(s)) {
            int rightReps = s.getRepsCompletedRight() != null ? s.getRepsCompletedRight() : s.getRepsCompleted();
            return s.getRepsCompleted() + rightReps;
        }
        return s.getRepsCompleted() + (s.getRepsCompletedRight() != null ? s.getRepsCompletedRight() : 0);
    }

    private double getSetWeight(WorkoutSet s) {
        return s.getWeightKg() != null ? s.getWeightKg().doubleValue() : 0.0;
    }

    private double getSetPerf(WorkoutSet s) {
        return getSetWeight(s) * getTotalReps(s);
    }

    private double computeMedian(double[] values) {
        if (values.length == 0) return 0;
        double[] sorted = Arrays.copyOf(values, values.length);
        Arrays.sort(sorted);
        int mid = sorted.length / 2;
        if (sorted.length % 2 == 1) {
            return sorted[mid];
        }
        return (sorted[mid - 1] + sorted[mid]) / 2.0;
    }

    private List<WorkoutSet> filterUpwardSpikes(List<WorkoutSet> sets) {
        if (sets.size() < 3) {
            return sets;
        }
        boolean hasPositiveWeight = sets.stream().anyMatch(s -> getSetWeight(s) > 0);
        double medianPerf = computeMedian(sets.stream().mapToDouble(this::getSetPerf).toArray());
        double medianWeight = computeMedian(sets.stream().mapToDouble(this::getSetWeight).toArray());
        double medianReps = computeMedian(sets.stream().mapToDouble(this::getTotalReps).toArray());

        List<WorkoutSet> normalSets = new ArrayList<>();
        for (WorkoutSet s : sets) {
            if (hasPositiveWeight && medianPerf > 0) {
                boolean perfOk = getSetPerf(s) <= medianPerf * OUTLIER_HIGH_RATIO + EPSILON;
                boolean weightOk = medianWeight <= 0 || getSetWeight(s) <= medianWeight * OUTLIER_HIGH_RATIO + EPSILON;
                if (perfOk && weightOk) {
                    normalSets.add(s);
                }
            } else if (medianReps > 0) {
                if (getTotalReps(s) <= medianReps * OUTLIER_HIGH_RATIO + EPSILON) {
                    normalSets.add(s);
                }
            } else {
                normalSets.add(s);
            }
        }
        return normalSets.isEmpty() ? sets : normalSets;
    }

    private Optional<HistoricalReference> extractHistoricalReference(
            List<WorkoutSet> sessionSets,
            int minReps,
            int maxReps,
            boolean isAmrap,
            boolean isUnilateral) {
        List<WorkoutSet> compatible = new ArrayList<>();
        for (WorkoutSet hs : sessionSets) {
            if (hs.getRepsCompleted() == null) continue;
            if (isAmrap) {
                compatible.add(hs);
            } else {
                int effectiveReps = (isUnilateral && hs.getRepsCompletedRight() != null)
                    ? Math.min(hs.getRepsCompleted(), hs.getRepsCompletedRight())
                    : hs.getRepsCompleted();
                if (effectiveReps >= minReps - 1 && effectiveReps <= maxReps + 5) {
                    compatible.add(hs);
                }
            }
        }
        if (compatible.isEmpty()) {
            return Optional.empty();
        }
        List<WorkoutSet> cleaned = filterUpwardSpikes(compatible);
        double maxPerf = 0;
        double maxWeight = 0;
        double maxRepsVal = 0;
        for (WorkoutSet hs : cleaned) {
            maxPerf = Math.max(maxPerf, getSetPerf(hs));
            maxWeight = Math.max(maxWeight, getSetWeight(hs));
            maxRepsVal = Math.max(maxRepsVal, getTotalReps(hs));
        }
        if (maxPerf > 0 || maxRepsVal > 0) {
            return Optional.of(new HistoricalReference(maxPerf, maxWeight, maxRepsVal));
        }
        return Optional.empty();
    }

    private boolean hasMatchingProgrammedRepTarget(
            List<WorkoutSet> sessionSets,
            int minReps,
            int maxReps,
            boolean isAmrap) {
        if (sessionSets.isEmpty()) return false;
        SessionExercise hse = sessionSets.get(0).getSessionExercise();
        if (hse == null || hse.isAmrap() != isAmrap) {
            return false;
        }
        if (isAmrap) {
            return true;
        }
        if (hse.getReps() == null) {
            return false;
        }
        int hMin = hse.getReps();
        int hMax = hse.getRepsMax() != null ? hse.getRepsMax() : hMin;
        return hMin == minReps && hMax == maxReps;
    }

    private Optional<HistoricalReference> findHistoricalReference(SessionExercise se, UUID userId, UUID sessionId) {
        if (se == null || se.getExercise() == null || se.getExercise().getId() == null || userId == null || sessionId == null) {
            return Optional.empty();
        }

        List<WorkoutSet> historical = setRepository.findCompletedSetsForExerciseExcludingSession(
            se.getExercise().getId(), userId, sessionId
        );
        if (historical == null || historical.isEmpty()) {
            return Optional.empty();
        }

        UUID currentDayTemplateId = (se.getSession() != null && se.getSession().getDayTemplate() != null)
            ? se.getSession().getDayTemplate().getId()
            : null;
        int minReps = se.getReps() != null ? se.getReps() : 10;
        int maxReps = se.getRepsMax() != null ? se.getRepsMax() : minReps;
        boolean isAmrap = se.isAmrap();
        boolean isUnilateral = se.getExercise().isUnilateral();

        Map<UUID, List<WorkoutSet>> bySession = new LinkedHashMap<>();
        for (WorkoutSet hs : historical) {
            if (hs.getSession() != null && hs.getSession().getId() != null) {
                bySession.computeIfAbsent(hs.getSession().getId(), k -> new ArrayList<>()).add(hs);
            }
        }

        // Priority 1: Same day template and compatible rep range
        if (currentDayTemplateId != null) {
            for (List<WorkoutSet> sessionSets : bySession.values()) {
                WorkoutSession hsSession = sessionSets.get(0).getSession();
                if (hsSession.getDayTemplate() != null
                        && currentDayTemplateId.equals(hsSession.getDayTemplate().getId())) {
                    Optional<HistoricalReference> ref = extractHistoricalReference(
                        sessionSets, minReps, maxReps, isAmrap, isUnilateral
                    );
                    if (ref.isPresent()) {
                        return ref;
                    }
                }
            }
        }

        // Priority 2: Other day template with matching programmed rep target
        for (List<WorkoutSet> sessionSets : bySession.values()) {
            if (hasMatchingProgrammedRepTarget(sessionSets, minReps, maxReps, isAmrap)) {
                Optional<HistoricalReference> ref = extractHistoricalReference(
                    sessionSets, minReps, maxReps, isAmrap, isUnilateral
                );
                if (ref.isPresent()) {
                    return ref;
                }
            }
        }

        // Priority 3: Fallback to most recent session with compatible logged reps
        for (List<WorkoutSet> sessionSets : bySession.values()) {
            Optional<HistoricalReference> ref = extractHistoricalReference(
                sessionSets, minReps, maxReps, isAmrap, isUnilateral
            );
            if (ref.isPresent()) {
                return ref;
            }
        }

        return Optional.empty();
    }

    private boolean isOutlierRatio(double value, double ref) {
        if (ref <= 0) return false;
        double ratio = value / ref;
        return ratio < (OUTLIER_LOW_RATIO - EPSILON) || ratio > (OUTLIER_HIGH_RATIO + EPSILON);
    }

    private boolean isWithinProgrammedRepRange(WorkoutSet s) {
        SessionExercise se = s.getSessionExercise();
        if (se == null || se.isAmrap() || se.getReps() == null || s.getRepsCompleted() == null) {
            return false;
        }
        int minReps = se.getReps();
        int maxReps = se.getRepsMax() != null ? se.getRepsMax() : minReps;
        int minSide = s.getRepsCompleted();
        int maxSide = s.getRepsCompleted();
        if (isUnilateralSet(s) && s.getRepsCompletedRight() != null) {
            minSide = Math.min(s.getRepsCompleted(), s.getRepsCompletedRight());
            maxSide = Math.max(s.getRepsCompleted(), s.getRepsCompletedRight());
        }
        return minSide >= minReps && maxSide <= maxReps;
    }

    private boolean isSetOutlier(WorkoutSet s, double refPerf, double refWeight, double refReps, boolean hasPositiveWeight) {
        if (s.getRepsCompleted() == null) return false;
        if (hasPositiveWeight && refPerf > 0) {
            double weight = getSetWeight(s);
            if (refWeight > 0 && isOutlierRatio(weight, refWeight)) {
                return true;
            }
            double perf = getSetPerf(s);
            if (isOutlierRatio(perf, refPerf)) {
                boolean upwardWithinTarget = perf > refPerf
                    && refWeight > 0
                    && weight <= refWeight * 1.15 + EPSILON
                    && isWithinProgrammedRepRange(s);
                if (!upwardWithinTarget) {
                    return true;
                }
            }
            return false;
        }
        if (refReps > 0) {
            double totalReps = getTotalReps(s);
            if (isOutlierRatio(totalReps, refReps)) {
                boolean upwardWithinTarget = totalReps > refReps && isWithinProgrammedRepRange(s);
                return !upwardWithinTarget;
            }
        }
        return false;
    }

    private double distanceToHistory(WorkoutSet s, HistoricalReference ref, boolean hasPositiveWeight) {
        if (hasPositiveWeight && ref.maxPerf() > 0) {
            double perfDist = Math.abs(Math.log(Math.max(getSetPerf(s), 0.01) / ref.maxPerf()));
            double weightDist = ref.maxWeight() > 0
                ? Math.abs(Math.log(Math.max(getSetWeight(s), 0.01) / ref.maxWeight()))
                : 0.0;
            return perfDist + weightDist;
        }
        if (ref.maxReps() > 0) {
            return Math.abs(Math.log(Math.max(getTotalReps(s), 0.1) / ref.maxReps()));
        }
        return 0.0;
    }

    private ExerciseBaseline buildExerciseBaseline(List<WorkoutSet> allSessionSets, SessionExercise se, UUID userId, UUID sessionId) {
        List<WorkoutSet> exerciseSets = new ArrayList<>();
        if (allSessionSets != null && se != null && se.getId() != null) {
            for (WorkoutSet s : allSessionSets) {
                if (s.getSessionExercise() != null
                        && se.getId().equals(s.getSessionExercise().getId())
                        && s.getRepsCompleted() != null) {
                    exerciseSets.add(s);
                }
            }
        }

        if (exerciseSets.isEmpty()) {
            return new ExerciseBaseline(0, 0, 0, 0, false);
        }

        Optional<HistoricalReference> histOpt = findHistoricalReference(se, userId, sessionId);
        boolean hasPositiveWeight = exerciseSets.stream().anyMatch(s -> getSetWeight(s) > 0)
            || (histOpt.isPresent() && histOpt.get().maxWeight() > 0);

        if (exerciseSets.size() == 1) {
            WorkoutSet s1 = exerciseSets.get(0);
            double p1 = getSetPerf(s1);
            double w1 = getSetWeight(s1);
            double r1 = getTotalReps(s1);
            if (histOpt.isPresent()) {
                HistoricalReference h = histOpt.get();
                return new ExerciseBaseline(p1, h.maxPerf(), h.maxWeight(), h.maxReps(), hasPositiveWeight);
            }
            return new ExerciseBaseline(p1, p1, w1, r1, hasPositiveWeight);
        }

        if (exerciseSets.size() == 2) {
            WorkoutSet s1 = exerciseSets.get(0);
            WorkoutSet s2 = exerciseSets.get(1);
            double p1 = getSetPerf(s1);
            double w1 = getSetWeight(s1);
            double r1 = getTotalReps(s1);
            double p2 = getSetPerf(s2);
            double w2 = getSetWeight(s2);
            double r2 = getTotalReps(s2);

            boolean conflict = isSetOutlier(s1, p2, w2, r2, hasPositiveWeight)
                || isSetOutlier(s2, p1, w1, r1, hasPositiveWeight);

            if (!conflict) {
                double maxP = Math.max(p1, p2);
                double maxW = Math.max(w1, w2);
                double maxR = Math.max(r1, r2);
                return new ExerciseBaseline(maxP, maxP, maxW, maxR, hasPositiveWeight);
            }

            if (histOpt.isPresent()) {
                HistoricalReference h = histOpt.get();
                double dist1 = distanceToHistory(s1, h, hasPositiveWeight);
                double dist2 = distanceToHistory(s2, h, hasPositiveWeight);
                WorkoutSet anchor = dist1 <= dist2 ? s1 : s2;
                if (isSetOutlier(anchor, h.maxPerf(), h.maxWeight(), h.maxReps(), hasPositiveWeight)) {
                    return new ExerciseBaseline(h.maxPerf(), h.maxPerf(), h.maxWeight(), h.maxReps(), hasPositiveWeight);
                }
                double ap = getSetPerf(anchor);
                double aw = getSetWeight(anchor);
                double ar = getTotalReps(anchor);
                return new ExerciseBaseline(ap, ap, aw, ar, hasPositiveWeight);
            }

            return new ExerciseBaseline(p1, p1, w1, r1, hasPositiveWeight);
        }

        List<WorkoutSet> normalSets = filterUpwardSpikes(exerciseSets);
        double maxP = 0;
        double maxW = 0;
        double maxR = 0;
        for (WorkoutSet s : normalSets) {
            maxP = Math.max(maxP, getSetPerf(s));
            maxW = Math.max(maxW, getSetWeight(s));
            maxR = Math.max(maxR, getTotalReps(s));
        }
        return new ExerciseBaseline(maxP, maxP, maxW, maxR, hasPositiveWeight);
    }

    private String calculatePerformanceStatus(WorkoutSet set, ExerciseBaseline baseline) {
        if (set.getRepsCompleted() == null) return "GOOD";

        if (isSetOutlier(
                set,
                baseline.outlierRefPerf(),
                baseline.outlierRefWeight(),
                baseline.outlierRefReps(),
                baseline.hasPositiveWeight())) {
            return "SUSPICIOUS";
        }

        Double ratio = null;
        if (set.getWeightKg() != null && baseline.sessionNormalMaxPerf() > 0) {
            double perf = getSetPerf(set);
            ratio = perf / baseline.sessionNormalMaxPerf();
        }

        if (ratio != null && ratio < 0.70) {
            return "CRITICAL";
        }

        if (ratio != null && ratio < 0.80) {
            return "WARNING";
        }

        SessionExercise se = set.getSessionExercise();
        if (se != null && !se.isAmrap() && se.getReps() != null) {
            boolean isUnilateral = se.getExercise() != null && se.getExercise().isUnilateral();
            int effectiveReps = (isUnilateral && set.getRepsCompletedRight() != null)
                    ? Math.min(set.getRepsCompleted(), set.getRepsCompletedRight())
                    : set.getRepsCompleted();
            if (effectiveReps < se.getReps()) {
                return "WARNING";
            }
        }

        return "GOOD";
    }

    private record PrResult(boolean isNewPr, java.math.BigDecimal previousWeight, Integer previousReps) {}

    private PrResult checkPr(UUID userId, WorkoutSet set) {
        if (set.getWeightKg() == null || set.getRepsCompleted() == null) return new PrResult(false, null, null);
        
        boolean isUnilateral = set.getSessionExercise().getExercise().isUnilateral();
        int effectiveReps = isUnilateral 
            ? (set.getRepsCompletedRight() != null ? Math.min(set.getRepsCompleted(), set.getRepsCompletedRight()) : set.getRepsCompleted())
            : set.getRepsCompleted();
            
        String bucket = getBucketForReps(effectiveReps);
        List<com.trainingapp.training.dto.ExercisePrProjection> prs = setRepository.findPersonalRecordsByUserIdExcludingSession(userId, set.getSession().getId());
        return evaluatePrAgainstList(set, effectiveReps, bucket, prs);
    }

    private PrResult checkPrWithPreloadedPrs(WorkoutSet set, List<com.trainingapp.training.dto.ExercisePrProjection> prs) {
        if (set.getWeightKg() == null || set.getRepsCompleted() == null) {
            return new PrResult(false, null, null);
        }

        boolean isUnilateral = set.getSessionExercise().getExercise().isUnilateral();
        int effectiveReps = isUnilateral
            ? (set.getRepsCompletedRight() != null ? Math.min(set.getRepsCompleted(), set.getRepsCompletedRight()) : set.getRepsCompleted())
            : set.getRepsCompleted();

        String bucket = getBucketForReps(effectiveReps);
        return evaluatePrAgainstList(set, effectiveReps, bucket, prs);
    }

    private PrResult evaluatePrAgainstList(WorkoutSet set, int effectiveReps, String bucket, List<com.trainingapp.training.dto.ExercisePrProjection> prs) {
        for (com.trainingapp.training.dto.ExercisePrProjection pr : prs) {
            if (pr.getExerciseId().equals(set.getSessionExercise().getExercise().getId()) && pr.getBucket().equals(bucket)) {
                int weightComp = set.getWeightKg().compareTo(pr.getPrWeight());
                if (weightComp > 0) {
                    return new PrResult(true, pr.getPrWeight(), pr.getPrReps());
                } else if (weightComp == 0) {
                    return new PrResult(pr.getPrReps() != null && effectiveReps > pr.getPrReps(), pr.getPrWeight(), pr.getPrReps());
                } else {
                    return new PrResult(false, pr.getPrWeight(), pr.getPrReps());
                }
            }
        }
        // If there was no PR in this bucket before, this is a new PR
        return new PrResult(true, null, null);
    }

    private String getBucketForReps(int reps) {
        if (reps >= 1 && reps <= 5) return "1-5";
        if (reps >= 6 && reps <= 10) return "6-10";
        if (reps >= 11 && reps <= 15) return "11-15";
        if (reps >= 16 && reps <= 20) return "16-20";
        if (reps >= 21 && reps <= 25) return "21-25";
        if (reps >= 26 && reps <= 30) return "26-30";
        return "31+";
    }

    private WorkoutSetResponse mapToResponse(WorkoutSet set, ExerciseBaseline baseline, UUID userId) {
        String status = calculatePerformanceStatus(set, baseline);
        PrResult prResult = "SUSPICIOUS".equals(status)
            ? new PrResult(false, null, null)
            : checkPr(userId, set);
        return buildSetResponse(set, status, prResult);
    }

    private WorkoutSetResponse mapToResponse(WorkoutSet set, ExerciseBaseline baseline, List<com.trainingapp.training.dto.ExercisePrProjection> prs) {
        String status = calculatePerformanceStatus(set, baseline);
        PrResult prResult = "SUSPICIOUS".equals(status)
            ? new PrResult(false, null, null)
            : checkPrWithPreloadedPrs(set, prs);
        return buildSetResponse(set, status, prResult);
    }

    private WorkoutSetResponse buildSetResponse(WorkoutSet set, String status, PrResult prResult) {
        return new WorkoutSetResponse(
            set.getId(),
            set.getSession().getId(),
            set.getSessionExercise().getId(),
            set.getSetNumber(),
            set.getRepsCompleted(),
            set.getRepsCompletedRight(),
            set.getWeightKg(),
            set.getLoggedAt(),
            status,
            prResult.isNewPr(),
            prResult.previousWeight(),
            prResult.previousReps()
        );
    }
}
