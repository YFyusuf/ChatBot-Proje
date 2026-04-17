package com.datapulse.backend.DTO;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class PaymentRequest {
    private double amount;   // TRY cinsinden tutar
    private String currency; // "try"
}
