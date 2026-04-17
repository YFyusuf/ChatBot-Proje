package com.datapulse.backend.controller;

import com.datapulse.backend.DTO.PaymentRequest;
import com.stripe.Stripe;
import com.stripe.exception.StripeException;
import com.stripe.model.PaymentIntent;
import com.stripe.param.PaymentIntentCreateParams;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/payment")
@RequiredArgsConstructor
public class PaymentController {

    @Value("${stripe.secret-key}")
    private String stripeSecretKey;

    @Value("${stripe.publishable-key}")
    private String stripePublishableKey;

    @PostMapping("/create-intent")
    public ResponseEntity<?> createPaymentIntent(@RequestBody PaymentRequest request) {
        try {
            if (stripeSecretKey == null || stripeSecretKey.isBlank()) {
                return ResponseEntity.badRequest().body(Map.of(
                        "error", "Stripe secret key is not configured. Set STRIPE_SECRET_KEY."
                ));
            }

            Stripe.apiKey = stripeSecretKey;

            // Stripe expects the amount in the smallest currency unit.
            long amountInCents = Math.round(request.getAmount() * 100);
            String currency = (request.getCurrency() != null && !request.getCurrency().isBlank())
                    ? request.getCurrency().toLowerCase()
                    : "try";

            PaymentIntentCreateParams params = PaymentIntentCreateParams.builder()
                    .setAmount(amountInCents)
                    .setCurrency(currency)
                    .build();

            PaymentIntent intent = PaymentIntent.create(params);

            return ResponseEntity.ok(Map.of(
                    "clientSecret", intent.getClientSecret(),
                    "paymentIntentId", intent.getId()
            ));

        } catch (StripeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", e.getMessage(),
                    "stripeCode", e.getCode() != null ? e.getCode() : "unknown"
            ));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/config")
    public ResponseEntity<Map<String, String>> getPublishableKey() {
        if (stripePublishableKey == null || stripePublishableKey.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", "Stripe publishable key is not configured. Set STRIPE_PUBLISHABLE_KEY."
            ));
        }
        return ResponseEntity.ok(Map.of("publishableKey", stripePublishableKey));
    }
}
