package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;

import org.eqdev.server.dto.CardFilter;
import org.eqdev.server.dto.response.CardResponse;
import org.eqdev.server.model.Card;
import org.eqdev.server.repository.CardRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

@ExtendWith(MockitoExtension.class)
public class CardServiceTest {

    @Mock
    private CardRepository cardRepository;

    @InjectMocks
    private CardService cardService;

    @Test
    public void shouldReturnCardsWhenSearchingByName() {
        Card heartfireHero = new Card();
        heartfireHero.setCardId(1L);
        heartfireHero.setCardName("Heartfire Hero");

        when(cardRepository.findByCardNameContainingIgnoreCaseOrFlavorNameContainingIgnoreCase(
            anyString(), anyString(), any(Pageable.class)))
            .thenReturn(List.of(heartfireHero));

        List<CardResponse> results = cardService.searchCardsByName("Heartfire Hero", 0, 1);

        assertEquals(1, results.size());
        assertEquals("Heartfire Hero", results.get(0).cardName());

        verify(cardRepository, times(1))
            .findByCardNameContainingIgnoreCaseOrFlavorNameContainingIgnoreCase(
                eq("Heartfire Hero"), eq("Heartfire Hero"), any(Pageable.class));
    }

    @Test
    void searchCardsAdvanced_ShouldDelegateDistinctSpecificationToRepository() {
        Card oculus = new Card();
        oculus.setCardId(1L);
        oculus.setCardName("Abhorrent Oculus");
        oculus.setCardSet("DSK");

        Card ajani = new Card();
        ajani.setCardId(3L);
        ajani.setCardName("Ajani, Caller of the Pride");

        when(cardRepository.findAll(org.mockito.ArgumentMatchers.<Specification<Card>>any(), any(PageRequest.class)))
            .thenReturn(new PageImpl<>(List.of(oculus, ajani)));

        CardFilter filter = new CardFilter(null, null, null, null, null, null, null, null, null);
        List<CardResponse> results = cardService.searchCardsAdvanced(filter, 0, 10);

        assertEquals(2, results.size());
        assertEquals("Abhorrent Oculus", results.get(0).cardName());
        assertEquals("Ajani, Caller of the Pride", results.get(1).cardName());
    }

    @Test
    void searchCardsAdvanced_ShouldReturnEmptyList_WhenNoMatchFound() {
        when(cardRepository.findAll(org.mockito.ArgumentMatchers.<Specification<Card>>any(), any(PageRequest.class)))
            .thenReturn(new PageImpl<>(List.of()));

        CardFilter filter = new CardFilter("NonExistentCard", null, null, null, null, null, null, null, null);
        List<CardResponse> results = cardService.searchCardsAdvanced(filter, 0, 10);

        assertEquals(0, results.size());
    }

    @Test
    void singleFilterMethods_ShouldUseDatabaseSpecificationsInsteadOfFindAll() {
        Card dragon = new Card();
        dragon.setCardId(5L);
        dragon.setCardName("Shivan Dragon");
        when(cardRepository.findAll(org.mockito.ArgumentMatchers.<Specification<Card>>any(), any(Sort.class)))
            .thenReturn(List.of(dragon));

        assertEquals(1, cardService.searchCardsByRarity("rare").size());
        assertEquals(1, cardService.searchCardsByType("creature").size());
        assertEquals(1, cardService.searchCardsByColor("R").size());
        assertEquals(1, cardService.searchCardsByColorIdentity("R").size());
        assertEquals(1, cardService.searchCardsBySet("fdn").size());
        assertEquals(1, cardService.searchCardsBySetName("Foundations").size());

        verify(cardRepository, times(6))
            .findAll(org.mockito.ArgumentMatchers.<Specification<Card>>any(), any(Sort.class));
        verify(cardRepository, never()).findAll();
    }

    @Test
    void getCardsByIds_ShouldReturnMapKeyedByCardId() {
        Card bolt = new Card();
        bolt.setCardId(10L);
        bolt.setCardName("Lightning Bolt");

        Card lotus = new Card();
        lotus.setCardId(20L);
        lotus.setCardName("Black Lotus");

        when(cardRepository.findAllById(List.of(10L, 20L))).thenReturn(List.of(bolt, lotus));

        Map<Long, CardResponse> result = cardService.getCardsByIds(List.of(10L, 20L));

        assertEquals(2, result.size());
        assertEquals("Lightning Bolt", result.get(10L).cardName());
        assertEquals("Black Lotus", result.get(20L).cardName());
    }

    @Test
    void getCardsByIds_EmptyInput_ShouldNotHitRepository() {
        Map<Long, CardResponse> result = cardService.getCardsByIds(List.of());

        assertTrue(result.isEmpty());
        verify(cardRepository, never()).findAllById(any());
    }

    @Test
    void getCardPrintings_ShouldReturnAllPrintingsForExactCardName() {
        Card alphaRing = new Card();
        alphaRing.setCardId(1L);
        alphaRing.setCardName("Sol Ring");
        alphaRing.setCardSet("lea");

        Card cmdRing = new Card();
        cmdRing.setCardId(2L);
        cmdRing.setCardName("Sol Ring");
        cmdRing.setCardSet("cmd");

        when(cardRepository.findAllPrintingsByCardName("sol ring"))
            .thenReturn(List.of(cmdRing, alphaRing));

        List<CardResponse> result = cardService.getCardPrintings("sol ring");

        assertEquals(2, result.size());
        assertEquals("cmd", result.get(0).cardSet());
        assertEquals("lea", result.get(1).cardSet());
        verify(cardRepository).findAllPrintingsByCardName("sol ring");
    }
}
