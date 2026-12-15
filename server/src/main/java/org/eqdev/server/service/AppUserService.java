package org.eqdev.server.service;

import java.util.List;

import org.eqdev.server.dto.RegisterUser;
import org.eqdev.server.dto.UpdateUserProfile;
import org.eqdev.server.dto.response.UserResponse;
import org.eqdev.server.exception.DuplicateResourceException;
import org.eqdev.server.exception.UserNotFoundException;
import org.eqdev.server.model.AppUser;
import org.eqdev.server.repository.AppUserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import lombok.extern.slf4j.Slf4j;

@Service
@Slf4j
@Transactional
public class AppUserService {
    private final AppUserRepository userRepository;

    public AppUserService(AppUserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<UserResponse> getAllUsers() {
        return userRepository.findAll().stream()
            .map(UserResponse::from)
            .toList();
    }

    public UserResponse registerUser(RegisterUser input) {
        if (userRepository.existsByUsername(input.username())) {
            throw new DuplicateResourceException("Username already taken");
        }
        if (userRepository.existsByEmail(input.email())) {
            throw new DuplicateResourceException("Email already in use");
        }
        AppUser newUser = new AppUser(input.username(), input.email(), input.password(), "ROLE_USER");
        return UserResponse.from(userRepository.save(newUser));
    }

    public boolean deleteUserAccount(Long id) {
        if (!userRepository.existsById(id)) {
            throw new UserNotFoundException("User with ID " + id + " not found");
        }
        userRepository.deleteById(id);
        return true;
    }

    public UserResponse updateProfile(UpdateUserProfile input) {
        AppUser user = userRepository.findByUsername(input.username())
            .orElseThrow(() -> new UserNotFoundException("User " + input.username() + " not found"));

        if (input.username() != null && !input.username().equals(user.getUsername())) {
            if (userRepository.existsByUsername(input.username())) {
                throw new DuplicateResourceException("Username already taken");
            }
            user.setUsername(input.username());
        }
        if (input.email() != null && !input.email().equals(user.getEmail())) {
            if (userRepository.existsByEmail(input.email())) {
                throw new DuplicateResourceException("Email already in use");
            }
            user.setEmail(input.email());
        }

        if (input.password() != null) {
            user.setPassword(input.password());
        }
        return UserResponse.from(userRepository.save(user));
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
}
