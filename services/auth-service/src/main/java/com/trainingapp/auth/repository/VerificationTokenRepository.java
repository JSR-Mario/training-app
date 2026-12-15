package com.trainingapp.auth.repository;

import com.trainingapp.auth.domain.User;
import com.trainingapp.auth.domain.VerificationToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

/**
 * Spring Data JPA repository for {@link VerificationToken}.
 */
@Repository
public interface VerificationTokenRepository extends JpaRepository<VerificationToken, UUID> {

    @Query("SELECT t FROM VerificationToken t JOIN FETCH t.user WHERE t.token = :token")
    Optional<VerificationToken> findByToken(@Param("token") String token);

    Optional<VerificationToken> findByUser(User user);

    @Modifying
    @Query("DELETE FROM VerificationToken t WHERE t.user = :user")
    void deleteByUser(@Param("user") User user);
}
