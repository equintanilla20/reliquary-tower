package org.eqdev.server.controller;

import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.dto.response.UserInventoryResponse;
import org.eqdev.server.service.CardService;
import org.eqdev.server.service.UserInventoryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.graphql.test.autoconfigure.GraphQlTest;
import org.springframework.graphql.test.tester.GraphQlTester;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

@GraphQlTest(UserInventoryGraphQLController.class)
class UserInventoryGraphQLControllerTest {

    @Autowired
    private GraphQlTester graphQlTester;

    @MockitoBean
    private UserInventoryService userInventoryService;

    @MockitoBean
    private CardService cardService;

    @Test
    void userInventory_ShouldReturnFlattenedItemsAndBatchLoadCards() {
        UserInventoryResponse nonFoil = new UserInventoryResponse(1L, 100L, 3, false);
        UserInventoryResponse foil = new UserInventoryResponse(1L, 100L, 1, true);
        CardResponse lotus = new CardResponse(
            100L, null, "Black Lotus", "rare", "Artifact", 0.0,
            null, null, "lea", "Alpha", null, null, List.of(), null, null, null, null, null, null, null
        );

        when(userInventoryService.getUserInventory(1L)).thenReturn(List.of(nonFoil, foil));
        when(cardService.getCardsByIds(Set.of(100L))).thenReturn(Map.of(100L, lotus));

        graphQlTester.document("""
                query {
                    userInventory(userId: "1") {
                        userId
                        cardId
                        quantity
                        isFoil
                        card {
                            cardName
                        }
                    }
                }
                """)
            .execute()
            .path("userInventory[0].quantity").entity(Integer.class).isEqualTo(3)
            .path("userInventory[0].isFoil").entity(Boolean.class).isEqualTo(false)
            .path("userInventory[0].card.cardName").entity(String.class).isEqualTo("Black Lotus")
            .path("userInventory[1].quantity").entity(Integer.class).isEqualTo(1)
            .path("userInventory[1].isFoil").entity(Boolean.class).isEqualTo(true)
            .path("userInventory[1].card.cardName").entity(String.class).isEqualTo("Black Lotus");

        verify(cardService, times(1)).getCardsByIds(Set.of(100L));
    }

    @Test
    void addCardToInventory_DefaultAndFoil_ShouldReturnSavedItem() {
        UserInventoryResponse saved = new UserInventoryResponse(1L, 100L, 2, true);
        when(userInventoryService.addCardToInventory(1L, 100L, 2, true)).thenReturn(saved);

        graphQlTester.document("""
                mutation {
                    addCardToInventory(userId: "1", cardId: "100", quantity: 2, isFoil: true) {
                        userId
                        cardId
                        quantity
                        isFoil
                    }
                }
                """)
            .execute()
            .path("addCardToInventory.userId").entity(String.class).isEqualTo("1")
            .path("addCardToInventory.cardId").entity(String.class).isEqualTo("100")
            .path("addCardToInventory.quantity").entity(Integer.class).isEqualTo(2)
            .path("addCardToInventory.isFoil").entity(Boolean.class).isEqualTo(true);
    }

    @Test
    void updateInventoryQuantity_ZeroQuantity_ShouldReturnNull() {
        when(userInventoryService.updateInventoryQuantity(1L, 100L, 0, false)).thenReturn(Optional.empty());

        graphQlTester.document("""
                mutation {
                    updateInventoryQuantity(userId: "1", cardId: "100", quantity: 0) {
                        quantity
                    }
                }
                """)
            .execute()
            .path("updateInventoryQuantity").valueIsNull();
    }

    @Test
    void removeCardFromInventory_ShouldReturnBoolean() {
        when(userInventoryService.removeCardFromInventory(1L, 100L, 1, false)).thenReturn(true);

        graphQlTester.document("""
                mutation {
                    removeCardFromInventory(userId: "1", cardId: "100", quantity: 1)
                }
                """)
            .execute()
            .path("removeCardFromInventory").entity(Boolean.class).isEqualTo(true);
    }
}
