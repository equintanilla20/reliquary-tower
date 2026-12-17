package org.eqdev.server.repository;

import java.util.Collection;
import java.util.List;

import org.eqdev.server.model.UserInventory;
import org.eqdev.server.model.UserInventoryId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserInventoryRepository extends JpaRepository<UserInventory, UserInventoryId> {
    List<UserInventory> findByIdUserId(Long userId);

    @Query("""
        SELECT ui FROM UserInventory ui
        JOIN FETCH ui.card c
        WHERE ui.id.userId = :userId
          AND LOWER(c.cardName) IN :cardNames
        """)
    List<UserInventory> findByUserIdAndCardNamesIgnoreCase(
        @Param("userId") Long userId,
        @Param("cardNames") Collection<String> cardNames
    );
}
