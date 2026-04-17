package com.datapulse.backend.repository;

import com.datapulse.backend.entity.Product;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProductRepository extends JpaRepository<Product, String> {

    @Query("SELECT p FROM Product p WHERE p.productId = :id")
    List<Product> findAllByProductId(@Param("id") String id);

    // Yeni eklenen ürünler önce, eski ürünler (created_at NULL) sonda
    @Query("SELECT p FROM Product p ORDER BY CASE WHEN p.createdAt IS NULL THEN 1 ELSE 0 END ASC, p.createdAt DESC, p.productId ASC")
    Page<Product> findAllSorted(Pageable pageable);

    // İsme göre arama (büyük/küçük harf duyarsız)
    @Query("SELECT p FROM Product p WHERE LOWER(p.productName) LIKE LOWER(CONCAT('%', :name, '%')) ORDER BY CASE WHEN p.createdAt IS NULL THEN 1 ELSE 0 END ASC, p.createdAt DESC, p.productName ASC")
    Page<Product> searchByProductName(@Param("name") String name, Pageable pageable);

    // Distinct kategoriler
    @Query("SELECT DISTINCT p.category FROM Product p WHERE p.category IS NOT NULL ORDER BY p.category ASC")
    List<String> findDistinctCategories();
}