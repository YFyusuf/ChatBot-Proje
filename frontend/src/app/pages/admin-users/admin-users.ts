import { Component, OnInit, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

interface AppUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  createdAt: string;
}

interface UserPage {
  content: AppUser[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin-users.html',
  styleUrl: './admin-users.scss'
})
export class AdminUsers implements OnInit {
  users = signal<AppUser[]>([]);
  loading = signal(true);
  loadingMore = signal(false);
  error = signal<string | null>(null);
  toast = signal<string | null>(null);
  confirmDeleteId = signal<number | null>(null);
  searchTerm = signal('');

  page = signal(0);
  size = signal(50);
  totalElements = signal(0);
  totalPages = signal(0);

  readonly hasMore = computed(() => this.page() + 1 < this.totalPages());
  readonly roles = ['INDIVIDUAL', 'CORPORATE', 'ADMIN'];

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.loadPage(0);
  }

  private loadPage(page: number) {
    const first = page === 0;
    first ? this.loading.set(true) : this.loadingMore.set(true);

    this.http
      .get<UserPage>(`http://localhost:8081/api/admin/users?page=${page}&size=${this.size()}`)
      .subscribe({
        next: (res) => {
          this.users.update(list => first ? res.content : [...list, ...res.content]);
          this.page.set(res.page);
          this.size.set(res.size);
          this.totalElements.set(res.totalElements);
          this.totalPages.set(res.totalPages);
          this.loading.set(false);
          this.loadingMore.set(false);
        },
        error: () => {
          this.error.set('Failed to load users.');
          this.loading.set(false);
          this.loadingMore.set(false);
        }
      });
  }

  loadMore() {
    if (!this.hasMore() || this.loadingMore()) return;
    this.loadPage(this.page() + 1);
  }

  get filtered(): AppUser[] {
    const t = this.searchTerm().toLowerCase();
    if (!t) return this.users();
    return this.users().filter(u =>
      u.email.toLowerCase().includes(t) ||
      u.firstName.toLowerCase().includes(t) ||
      u.lastName.toLowerCase().includes(t)
    );
  }

  onSearch(e: Event) { this.searchTerm.set((e.target as HTMLInputElement).value); }

  changeRole(user: AppUser, role: string) {
    this.http.put(`http://localhost:8081/api/admin/users/${user.id}/role`, { role }).subscribe({
      next: () => {
        this.users.update(list => list.map(u => u.id === user.id ? { ...u, role } : u));
        this.showToast(`${user.firstName}'s role updated to ${role}`);
      },
      error: () => this.showToast('Failed to update role.')
    });
  }

  confirmDelete(id: number) { this.confirmDeleteId.set(id); }
  cancelDelete() { this.confirmDeleteId.set(null); }

  deleteUser(id: number) {
    this.http.delete(`http://localhost:8081/api/admin/users/${id}`).subscribe({
      next: () => {
        this.users.update(list => list.filter(u => u.id !== id));
        this.totalElements.update(t => Math.max(0, t - 1));
        this.confirmDeleteId.set(null);
        this.showToast('User deleted successfully.');
      },
      error: () => { this.confirmDeleteId.set(null); this.showToast('Failed to delete user.'); }
    });
  }

  private showToast(msg: string) {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(null), 3000);
  }

  getInitials(u: AppUser): string {
    return (u.firstName.charAt(0) + u.lastName.charAt(0)).toUpperCase();
  }

  getRoleBadgeClass(role: string): string {
    return role === 'ADMIN' ? 'badge-admin' : role === 'CORPORATE' ? 'badge-corporate' : 'badge-individual';
  }
}
