package org.eqdev.server.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.Optional;

import org.eqdev.server.dto.LoginRequest;
import org.eqdev.server.dto.RegisterUser;
import org.eqdev.server.dto.UpdateUserProfile;
import org.eqdev.server.dto.response.AuthResponse;
import org.eqdev.server.dto.response.PublicUserResponse;
import org.eqdev.server.dto.response.UserResponse;
import org.eqdev.server.exception.DuplicateResourceException;
import org.eqdev.server.exception.InvalidCredentialsException;
import org.eqdev.server.exception.UserNotFoundException;
import org.eqdev.server.model.AppUser;
import org.eqdev.server.repository.AppUserRepository;
import org.eqdev.server.security.JwtService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AppUserServiceTest {

    @Mock
    private AppUserRepository userRepository;

    @Mock
    private JwtService jwtService;

    private PasswordEncoder passwordEncoder;
    private AppUserService userService;
    private AppUser testUser;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        userService = new AppUserService(userRepository, passwordEncoder, jwtService);

        testUser = new AppUser("mtg_wizard", "wizard@eqdev.org", passwordEncoder.encode("password123"), "ROLE_USER");
        testUser.setId(1L);

        lenient().when(jwtService.generateToken(any(AppUser.class), eq(false))).thenReturn("signed-jwt-token");
        lenient().when(jwtService.generateToken(any(AppUser.class), eq(true))).thenReturn("remember-me-jwt-token");
        lenient().when(jwtService.getExpirationSeconds(false)).thenReturn(86400L);
        lenient().when(jwtService.getExpirationSeconds(true)).thenReturn(2592000L);
    }

    @Test
    void registerUser_Success_ShouldHashPasswordAndReturnAuthPayload() {
        when(userRepository.existsByUsername("mtg_wizard")).thenReturn(false);
        when(userRepository.existsByEmail("wizard@eqdev.org")).thenReturn(false);
        when(userRepository.save(any(AppUser.class))).thenAnswer(invocation -> {
            AppUser u = invocation.getArgument(0);
            u.setId(1L);
            return u;
        });
        RegisterUser input = new RegisterUser("mtg_wizard", "wizard@eqdev.org", "password123");

        AuthResponse response = userService.registerUser(input);

        ArgumentCaptor<AppUser> captor = ArgumentCaptor.forClass(AppUser.class);
        verify(userRepository, times(1)).save(captor.capture());
        String storedHash = captor.getValue().getPassword();
        assertNotEquals("password123", storedHash);
        assertTrue(passwordEncoder.matches("password123", storedHash));

        assertEquals("signed-jwt-token", response.token());
        assertEquals("Bearer", response.tokenType());
        assertEquals(86400L, response.expiresIn());
        assertEquals("mtg_wizard", response.user().username());
    }

    @Test
    void registerUser_DuplicateUsername_ShouldThrowException() {
        when(userRepository.existsByUsername("mtg_wizard")).thenReturn(true);
        RegisterUser input = new RegisterUser("mtg_wizard", "other@email.com", "password123");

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
    void login_WithValidUsernameAndPassword_ShouldReturnAuthPayload() {
        when(userRepository.findByUsername("mtg_wizard")).thenReturn(Optional.of(testUser));

        AuthResponse response = userService.login(new LoginRequest("mtg_wizard", "password123"));

        assertEquals("signed-jwt-token", response.token());
        assertEquals("mtg_wizard", response.user().username());
    }

    @Test
    void login_WithRememberMeTrue_ShouldReturnExtendedJwtPayload() {
        when(userRepository.findByUsername("mtg_wizard")).thenReturn(Optional.of(testUser));

        AuthResponse response = userService.login(new LoginRequest("mtg_wizard", "password123", true));

        assertEquals("remember-me-jwt-token", response.token());
        assertEquals(2592000L, response.expiresIn());
        verify(jwtService).generateToken(testUser, true);
    }

    @Test
    void login_WithValidEmailAndPassword_ShouldReturnAuthPayload() {
        when(userRepository.findByUsername("wizard@eqdev.org")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("wizard@eqdev.org")).thenReturn(Optional.of(testUser));

        AuthResponse response = userService.login(new LoginRequest("wizard@eqdev.org", "password123"));

        assertEquals("signed-jwt-token", response.token());
        assertEquals("mtg_wizard", response.user().username());
    }

    @Test
    void login_WithWrongPassword_ShouldThrowInvalidCredentialsException() {
        when(userRepository.findByUsername("mtg_wizard")).thenReturn(Optional.of(testUser));

        assertThrows(InvalidCredentialsException.class, () -> {
            userService.login(new LoginRequest("mtg_wizard", "wrongpassword"));
        });
    }

    @Test
    void login_WithUnknownUser_ShouldThrowInvalidCredentialsException() {
        when(userRepository.findByUsername("ghost")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("ghost")).thenReturn(Optional.empty());

        assertThrows(InvalidCredentialsException.class, () -> {
            userService.login(new LoginRequest("ghost", "password123"));
        });
    }

    @Test
    void updateProfile_ByUserId_ShouldUpdateUsernameEmailAndHashNewPassword() {
        when(userRepository.findById(1L)).thenReturn(Optional.of(testUser));
        when(userRepository.existsByUsername("archmage")).thenReturn(false);
        when(userRepository.existsByEmail("archmage@eqdev.org")).thenReturn(false);
        when(userRepository.save(any(AppUser.class))).thenAnswer(i -> i.getArgument(0));

        UserResponse updated = userService.updateProfile(
            1L,
            new UpdateUserProfile("archmage", "archmage@eqdev.org", "newSecretPass99")
        );

        assertEquals("archmage", updated.username());
        assertEquals("archmage@eqdev.org", updated.email());
        assertNotEquals("newSecretPass99", testUser.getPassword());
        assertTrue(passwordEncoder.matches("newSecretPass99", testUser.getPassword()));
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

    @Test
    void searchUsers_ShouldTrimQueryAndReturnPublicUsers() {
        when(userRepository.findByUsernameContainingIgnoreCaseOrderByUsernameAsc("wiz", PageRequest.of(0, 10)))
            .thenReturn(List.of(testUser));

        List<PublicUserResponse> results = userService.searchUsers("  wiz  ", 0, 10);

        assertEquals(1, results.size());
        assertEquals(1L, results.get(0).id());
        assertEquals("mtg_wizard", results.get(0).username());
    }
}
