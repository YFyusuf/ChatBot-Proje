package com.datapulse.backend.config;

import com.datapulse.backend.entity.Role;
import com.datapulse.backend.entity.User;
import com.datapulse.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {
        upsertDemoUser("admin@datapulse.com", "Admin", "User", "admin123", Role.ADMIN);
        upsertDemoUser("corporate@datapulse.com", "Corporate", "Owner", "corporate123", Role.CORPORATE);
        upsertDemoUser("user@datapulse.com", "Demo", "Customer", "user123", Role.INDIVIDUAL);
    }

    private void upsertDemoUser(String email, String firstName, String lastName, String password, Role role) {
        User user = userRepository.findByEmail(email)
                .orElse(User.builder().email(email).build());

        user.setFirstName(firstName);
        user.setLastName(lastName);
        user.setPassword(passwordEncoder.encode(password));
        user.setRole(role);

        userRepository.save(user);
        System.out.printf("Demo user ready: %s / %s%n", email, password);
    }
}
