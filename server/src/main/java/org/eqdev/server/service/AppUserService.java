package org.eqdev.server.service;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.eqdev.server.dto.LoginRequest;
import org.eqdev.server.dto.RegisterUser;
import org.eqdev.server.dto.UpdateUserProfile;
import org.eqdev.server.dto.response.AuthResponse;
import org.eqdev.server.dto.response.PublicUserResponse;
import org.eqdev.server.dto.response.UserResponse;
import org.eqdev.server.exception.CardNotFoundException;
import org.eqdev.server.exception.DuplicateResourceException;
import org.eqdev.server.exception.InvalidCredentialsException;
import org.eqdev.server.exception.UserNotFoundException;
import org.eqdev.server.model.AppUser;
import org.eqdev.server.model.Card;
import org.eqdev.server.repository.AppUserRepository;
import org.eqdev.server.repository.CardRepository;
import org.eqdev.server.security.JwtService;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import lombok.extern.slf4j.Slf4j;

@Service
@Slf4j
@Transactional
public class AppUserService {
    private final AppUserRepository userRepository;
    private final CardRepository cardRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AppUserService(
        AppUserRepository userRepository,
        CardRepository cardRepository,
        PasswordEncoder passwordEncoder,
        JwtService jwtService
    ) {
        this.userRepository = userRepository;
        this.cardRepository = cardRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional(readOnly = true)
    public List<UserResponse> getAllUsers() {
        return userRepository.findAll().stream()
            .map(UserResponse::from)
            .toList();
    }

    public AuthResponse registerUser(RegisterUser input) {
        if (userRepository.existsByUsername(input.username())) {
            throw new DuplicateResourceException("Username already taken");
        }
        if (userRepository.existsByEmail(input.email())) {
            throw new DuplicateResourceException("Email already in use");
        }
        String encodedPassword = passwordEncoder.encode(input.password());
        AppUser newUser = new AppUser(input.username(), input.email(), encodedPassword, "ROLE_USER");
        AppUser savedUser = userRepository.save(newUser);
        log.info("User registered: userId={}", savedUser.getId());
        return buildAuthResponse(savedUser);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest input) {
        AppUser user = userRepository.findByUsername(input.usernameOrEmail())
            .or(() -> userRepository.findByEmail(input.usernameOrEmail()))
            .orElseThrow(() -> new InvalidCredentialsException("Invalid username or password"));

        if (!passwordEncoder.matches(input.password(), user.getPassword())) {
            throw new InvalidCredentialsException("Invalid username or password");
        }
        boolean rememberMe = Boolean.TRUE.equals(input.rememberMe());
        log.info("User logged in: userId={}, rememberMe={}", user.getId(), rememberMe);
        return buildAuthResponse(user, rememberMe);
    }

    public boolean deleteUserAccount(Long id) {
        if (!userRepository.existsById(id)) {
            throw new UserNotFoundException("User with ID " + id + " not found");
        }
        userRepository.deleteById(id);
        log.info("User account deleted: userId={}", id);
        return true;
    }

    public UserResponse updateProfile(Long userId, UpdateUserProfile input) {
        AppUser user = userRepository.findById(userId)
            .orElseThrow(() -> new UserNotFoundException("User with ID " + userId + " not found"));

        List<String> updatedFields = new ArrayList<>();
        if (input.username() != null && !input.username().equals(user.getUsername())) {
            if (userRepository.existsByUsername(input.username())) {
                throw new DuplicateResourceException("Username already taken");
            }
            user.setUsername(input.username());
            updatedFields.add("username");
        }
        if (input.email() != null && !input.email().equals(user.getEmail())) {
            if (userRepository.existsByEmail(input.email())) {
                throw new DuplicateResourceException("Email already in use");
            }
            user.setEmail(input.email());
            updatedFields.add("email");
        }
        if (input.password() != null) {
            user.setPassword(passwordEncoder.encode(input.password()));
            updatedFields.add("password");
        }
        boolean clearAvatar = Boolean.TRUE.equals(input.clearAvatar());
        if (clearAvatar && input.avatarCardId() != null) {
            throw new IllegalArgumentException("Cannot specify both avatarCardId and clearAvatar");
        }
        if (clearAvatar) {
            user.setAvatarCard(null);
            updatedFields.add("avatarCard");
        } else if (input.avatarCardId() != null) {
            Card avatarCard = cardRepository.findCardByCardId(input.avatarCardId())
                .orElseThrow(() -> new CardNotFoundException("Card with ID " + input.avatarCardId() + " not found"));
            if (!CardService.isEligibleAvatarType(avatarCard.getCardType())) {
                throw new IllegalArgumentException("Avatar card must be a Planeswalker or Legendary Creature");
            }
            if (avatarCard.getArtCropUri() == null || avatarCard.getArtCropUri().isBlank()) {
                throw new IllegalArgumentException("Selected card printing does not have artwork available");
            }
            user.setAvatarCard(avatarCard);
            updatedFields.add("avatarCard");
        }
        UserResponse saved = UserResponse.from(userRepository.save(user));
        log.info("User profile updated: userId={}, fieldsChanged={}", userId, updatedFields);
        return saved;
    }

    @Transactional(readOnly = true)
    public UserResponse getById(Long userId) {
        AppUser user = userRepository.findById(userId)
            .orElseThrow(() -> new UserNotFoundException("User with ID " + userId + " not found"));
        return UserResponse.from(user);
    }

    @Transactional(readOnly = true)
    public UserResponse getByUsername(String username) {
        AppUser user = userRepository.findByUsername(username)
            .orElseThrow(() -> new UserNotFoundException("User " + username + " not found"));
        return UserResponse.from(user);
    }

    @Transactional(readOnly = true)
    public UserResponse getByEmail(String email) {
        AppUser user = userRepository.findByEmail(email)
            .orElseThrow(() -> new UserNotFoundException("User with email " + email + " not found"));
        return UserResponse.from(user);
    }

    @Transactional(readOnly = true)
    public Optional<PublicUserResponse> findPublicUserByUsername(String username) {
        return userRepository.findByUsername(username.trim())
            .map(PublicUserResponse::from);
    }

    @Transactional(readOnly = true)
    public List<PublicUserResponse> searchUsers(String query, int page, int size) {
        String trimmed = query.trim();
        return userRepository.findByUsernameContainingIgnoreCaseOrderByUsernameAsc(
                trimmed, PageRequest.of(page, size)
            ).stream()
            .map(PublicUserResponse::from)
            .toList();
    }

    private AuthResponse buildAuthResponse(AppUser user) {
        return buildAuthResponse(user, false);
    }

    private AuthResponse buildAuthResponse(AppUser user, boolean rememberMe) {
        String token = jwtService.generateToken(user, rememberMe);
        return new AuthResponse(token, "Bearer", jwtService.getExpirationSeconds(rememberMe), UserResponse.from(user));
    }
}
