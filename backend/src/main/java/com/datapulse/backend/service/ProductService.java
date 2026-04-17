package com.datapulse.backend.service;

import com.datapulse.backend.DTO.ProductDTO;
import com.datapulse.backend.entity.Product;
import com.datapulse.backend.repository.ProductRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class ProductService {

    private final ProductRepository productRepository;

    @Autowired
    public ProductService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    public List<ProductDTO> getProductsByPage(int page, int size) {
        return productRepository.findAllSorted(PageRequest.of(page, size))
                .getContent()
                .stream()
                .map(this::convertToDTO)
                .collect(Collectors.toList());
    }

    public List<ProductDTO> searchByName(String name, int page, int size) {
        return productRepository.searchByProductName(name, PageRequest.of(page, size))
                .getContent()
                .stream()
                .map(this::convertToDTO)
                .collect(Collectors.toList());
    }

    public List<String> getDistinctCategories() {
        return productRepository.findDistinctCategories();
    }

    public ProductDTO getProductById(String id) {
        List<Product> results = productRepository.findAllByProductId(id);
        if (results.isEmpty()) throw new RuntimeException("Product not found: " + id);
        return convertToDTO(results.get(0));
    }

    public ProductDTO createProduct(ProductDTO dto) {
        Product product = new Product();
        product.setProductId(UUID.randomUUID().toString());
        applyDTO(product, dto);
        return convertToDTO(productRepository.save(product));
    }

    public ProductDTO updateProduct(String id, ProductDTO dto) {
        List<Product> results = productRepository.findAllByProductId(id);
        if (results.isEmpty()) throw new RuntimeException("Product not found: " + id);
        Product product = results.get(0);
        applyDTO(product, dto);
        return convertToDTO(productRepository.save(product));
    }

    public void deleteProduct(String id) {
        List<Product> results = productRepository.findAllByProductId(id);
        if (results.isEmpty()) throw new RuntimeException("Product not found: " + id);
        productRepository.delete(results.get(0));
    }

    private void applyDTO(Product product, ProductDTO dto) {
        product.setProductName(dto.getProductName());
        product.setCategory(dto.getCategory() != null ? dto.getCategory() : "General");
        product.setDiscountedPrice(dto.getDiscountedPrice());
        product.setActualPrice(dto.getActualPrice());
        product.setDiscountPercentage(dto.getDiscountPercentage());
        product.setRating(dto.getRating());
        product.setRatingCount(dto.getRatingCount());
        product.setAboutProduct(dto.getAboutProduct());
        product.setImgLink(dto.getImgLink());
        product.setProductLink(dto.getProductLink());
    }

    private ProductDTO convertToDTO(Product product) {
        ProductDTO dto = new ProductDTO();
        dto.setProductId(product.getProductId());
        dto.setProductName(product.getProductName());
        dto.setCategory(product.getCategory() != null ? product.getCategory() : "General");
        dto.setDiscountedPrice(product.getDiscountedPrice());
        dto.setActualPrice(product.getActualPrice());
        dto.setDiscountPercentage(product.getDiscountPercentage());
        dto.setRating(product.getRating());
        dto.setRatingCount(product.getRatingCount());
        dto.setAboutProduct(product.getAboutProduct());
        dto.setUserId(product.getUserId());
        dto.setUserName(product.getUserName());
        dto.setReviewId(product.getReviewId());
        dto.setReviewTitle(product.getReviewTitle());
        dto.setReviewContent(product.getReviewContent());
        dto.setImgLink(product.getImgLink());
        dto.setProductLink(product.getProductLink());
        return dto;
    }
}
