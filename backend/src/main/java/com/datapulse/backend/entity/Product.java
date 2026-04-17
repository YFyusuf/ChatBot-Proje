package com.datapulse.backend.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@Table(name = "products", schema = "public")
public class Product {

    @Id
    @Column(name = "product_id")
    private String productId;

    @Column(name = "product_name", columnDefinition = "TEXT")
    private String productName;

    @Column(name = "category")
    private String category;

    @Column(name = "discounted_price")
    private double discountedPrice;

    @Column(name = "actual_price")
    private double actualPrice;

    @Column(name = "discount_percentage")
    private BigDecimal discountPercentage;

    @Column(name = "rating")
    private BigDecimal rating;

    @Column(name = "rating_count")
    private Long ratingCount;

    @Column(name = "about_product", columnDefinition = "TEXT")
    private String aboutProduct;

    @Column(name = "user_id")
    private String userId;

    @Column(name = "user_name")
    private String userName;

    @Column(name = "review_id")
    private String reviewId;

    @Column(name = "review_title", columnDefinition = "TEXT")
    private String reviewTitle;

    @Column(name = "review_content", columnDefinition = "TEXT")
    private String reviewContent;

    @Column(name = "img_link", length = 1200)
    private String imgLink;

    @Column(name = "product_link", length = 1200)
    private String productLink;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;
}
