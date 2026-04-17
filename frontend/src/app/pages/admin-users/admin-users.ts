import { Component, OnInit, signal } from '@angular/core';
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
  error = signal<string | null>(null);
  toast = signal<string | null>(null);
  confirmDeleteId = signal<number | null>(null);
  searchTerm = signal('');

  readonly roles = ['INDIVIDUAL', 'CORPORATE', 'ADMIN'];

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.loadUsers();
  }

  loadUsers() {
    this.loading.set(true);
    this.http.get<AppUser[]>('http://localhost:8081/api/admin/users').subscribe({
      next: (data) => { this.users.set(data); this.loading.set(false); },
      error: () => { this.error.set('Failed to load users.'); this.loading.set(false); }
    });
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
