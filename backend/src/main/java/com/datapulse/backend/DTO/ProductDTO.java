package com.datapulse.backend.DTO;

import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
public class ProductDTO {

    private String productId;
    private String productName;
    private String category;
    private double discountedPrice;
    private double actualPrice;
    private BigDecimal discountPercentage;
    private BigDecimal rating;
    private Long ratingCount;
    private String aboutProduct;
    private String userId;
    private String userName;
    private String reviewId;
    private String reviewTitle;
    private String reviewContent;
    private String imgLink;
    private String productLink;
}
