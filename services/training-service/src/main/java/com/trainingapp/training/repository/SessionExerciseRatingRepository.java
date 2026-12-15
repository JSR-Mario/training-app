package com.trainingapp.training.repository;

import com.trainingapp.training.domain.SessionExerciseRating;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface SessionExerciseRatingRepository extends JpaRepository<SessionExerciseRating, UUID> {
    Optional<SessionExerciseRating> findBySessionIdAndSessionExerciseId(UUID sessionId, UUID sessionExerciseId);
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("DELETE FROM SessionExerciseRating r WHERE r.session.id = :sessionId AND r.sessionExercise.id = :sessionExerciseId")
    void deleteBySessionIdAndSessionExerciseId(@org.springframework.data.repository.query.Param("sessionId") UUID sessionId, @org.springframework.data.repository.query.Param("sessionExerciseId") UUID sessionExerciseId);
    List<SessionExerciseRating> findBySessionId(UUID sessionId);
    @org.springframework.data.jpa.repository.Query("SELECT se.exercise.id, AVG(r.rating) FROM SessionExerciseRating r JOIN r.sessionExercise se WHERE se.exercise.id IN :exerciseIds AND r.session.userId = :userId GROUP BY se.exercise.id")
    List<Object[]> getAverageRatingsForExercises(@org.springframework.data.repository.query.Param("userId") UUID userId, @org.springframework.data.repository.query.Param("exerciseIds") List<UUID> exerciseIds);
}
