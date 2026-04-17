import { Component, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

interface Review {
  review_id: string;
  product_name: string;
  reviewer_name: string;
  review_title: string;
  review_content: string;
  rating: number;
  category: string;
}

@Component({
  selector: 'app-reviews',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './reviews.html',
  styleUrl: './reviews.scss'
})
export class Reviews implements OnInit {
  reviews = signal<Review[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  filterRating = signal(0);

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.http.get<Review[]>('http://localhost:8081/api/reviews').subscribe({
      next: (data) => { this.reviews.set(data); this.loading.set(false); },
      error: () => { this.error.set('Failed to load reviews.'); this.loading.set(false); }
    });
  }

  get filtered(): Review[] {
    if (this.filterRating() === 0) return this.reviews();
    return this.reviews().filter(r => Math.round(Number(r.rating)) === this.filterRating());
  }

  setRatingFilter(r: number) {
    this.filterRating.set(this.filterRating() === r ? 0 : r);
  }

  getStars(rating: number): number[] {
    return Array(Math.round(Number(rating) || 0)).fill(0);
  }

  getEmptyStars(rating: number): number[] {
    return Array(5 - Math.round(Number(rating) || 0)).fill(0);
  }

  get avgRating(): number {
    if (!this.reviews().length) return 0;
    const sum = this.reviews().reduce((acc, r) => acc + Number(r.rating || 0), 0);
    return Math.round((sum / this.reviews().length) * 10) / 10;
  }
}
