package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.util.Optional;

import org.eqdev.server.dto.RegisterUser;
import org.eqdev.server.dto.response.UserResponse;
import org.eqdev.server.exception.DuplicateResourceException;
import org.eqdev.server.exception.UserNotFoundException;
import org.eqdev.server.model.AppUser;
import org.eqdev.server.repository.AppUserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AppUserServiceTest {

    @Mock
    private AppUserRepository userRepository;

    @InjectMocks
    private AppUserService userService;

    private AppUser testUser;

    @BeforeEach
    void setUp() {
        testUser = new AppUser("mtg_wizard", "wizard@eqdev.org", "password123", "ROLE_USER");
        testUser.setId(1L);
    }

    @Test
    void registerUser_Success_ShouldReturnSavedUser() {
        when(userRepository.existsByUsername("mtg_wizard")).thenReturn(false);
        when(userRepository.save(any(AppUser.class))).thenReturn(testUser);
        RegisterUser input = new RegisterUser("mtg_wizard", "wizard@eqdev.org", "password123");

        UserResponse savedUser = userService.registerUser(input);

        assertNotNull(savedUser);
        assertEquals("mtg_wizard", savedUser.username());
        assertEquals("wizard@eqdev.org", savedUser.email());
        assertEquals("ROLE_USER", savedUser.role());
        verify(userRepository, times(1)).save(any(AppUser.class));
    }

    @Test
    void registerUser_DuplicateUsername_ShouldThrowException() {
        when(userRepository.existsByUsername("mtg_wizard")).thenReturn(true);
        RegisterUser input = new RegisterUser("mtg_wizard", "other@email.com", "pass");

        DuplicateResourceException exception = assertThrows(DuplicateResourceException.class, () -> {
            userService.registerUser(input);
        });

        assertEquals("Username already taken", exception.getMessage());
        verify(userRepository, never()).save(any());
    }

    @Test
    void registerUser_DuplicateEmail_ShouldThrowDuplicateResourceException() {
        when(userRepository.existsByUsername("new_wizard")).thenReturn(false);
        when(userRepository.existsByEmail("wizard@eqdev.org")).thenReturn(true);
        RegisterUser input = new RegisterUser("new_wizard", "wizard@eqdev.org", "password123");

        DuplicateResourceException exception = assertThrows(DuplicateResourceException.class, () -> {
            userService.registerUser(input);
        });

        assertEquals("Email already in use", exception.getMessage());
        verify(userRepository, never()).save(any());
    }

    @Test
    void getByUsername_Found_ShouldReturnUser() {
        when(userRepository.findByUsername("mtg_wizard")).thenReturn(Optional.of(testUser));

        UserResponse foundUser = userService.getByUsername("mtg_wizard");

        assertEquals("mtg_wizard", foundUser.username());
    }

    @Test
    void getByUsername_NotFound_ShouldThrowUserNotFoundException() {
        when(userRepository.findByUsername("unknown")).thenReturn(Optional.empty());

        assertThrows(UserNotFoundException.class, () -> {
            userService.getByUsername("unknown");
        });
    }
}
