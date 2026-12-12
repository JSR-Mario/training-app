package com.trainingapp.training.repository;

import com.trainingapp.training.domain.DayExercise;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.UUID;

/** Spring Data JPA repository for {@link DayExercise} entities. */
public interface DayExerciseRepository extends JpaRepository<DayExercise, UUID> {
    List<DayExercise> findByDayTemplateIdOrderBySortOrderAsc(UUID dayTemplateId);
    void deleteByExerciseId(UUID exerciseId);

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
