package org.eqdev.server.repository;

import java.util.List;
import java.util.Optional;

import org.eqdev.server.model.AppUser;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {
    Optional<AppUser> findByUsername(String username);
    Optional<AppUser> findByEmail(String email);
    boolean existsByUsername(String username);
    boolean existsByEmail(String email);
    List<AppUser> findByUsernameContainingIgnoreCaseOrderByUsernameAsc(String username, Pageable pageable);
}
