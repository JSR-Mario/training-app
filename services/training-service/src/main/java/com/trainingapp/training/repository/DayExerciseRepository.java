package com.trainingapp.training.repository;

import com.trainingapp.training.domain.DayExercise;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.UUID;

/** Spring Data JPA repository for {@link DayExercise} entities. */
public interface DayExerciseRepository extends JpaRepository<DayExercise, UUID> {
    @EntityGraph(attributePaths = "exercise")
    List<DayExercise> findByDayTemplateIdOrderBySortOrderAsc(UUID dayTemplateId);

    @Modifying
    @Query("DELETE FROM DayExercise de WHERE de.exercise.id = :exerciseId")
    void deleteByExerciseId(@Param("exerciseId") UUID exerciseId);

    @Query("SELECT DISTINCT de.exercise.id FROM DayExercise de WHERE de.dayTemplate.id IN :dayIds")
    List<UUID> findDistinctExerciseIdsByDayTemplateIdIn(@Param("dayIds") List<UUID> dayIds);

    @Query("""
        SELECT de FROM DayExercise de
        WHERE de.dayTemplate.weekTemplate.program.id = :programId
          AND de.dayTemplate.id <> :excludedDayTemplateId
          AND de.exercise.id = :exerciseId
    """)
    List<DayExercise> findByProgramIdAndDayTemplateIdNotAndExerciseId(
            @Param("programId") UUID programId,
            @Param("excludedDayTemplateId") UUID excludedDayTemplateId,
            @Param("exerciseId") UUID exerciseId);
}
