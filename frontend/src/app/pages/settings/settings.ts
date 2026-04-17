import { Component, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './settings.html',
  styleUrl: './settings.scss'
})
export class Settings implements OnInit {
  saved = signal(false);
  activeTab = signal('commerce');

  settings = {
    freeShippingThreshold: 2000,
    taxRate: 18,
    emailNotifications: true,
    orderAlerts: true,
    lowStockAlerts: false,
  };

  ngOnInit() {
    const stored = localStorage.getItem('dp_store_settings');
    if (stored) {
      try { Object.assign(this.settings, JSON.parse(stored)); } catch {}
    }
  }

  setTab(tab: string) { this.activeTab.set(tab); }

  saveSettings() {
    localStorage.setItem('dp_store_settings', JSON.stringify(this.settings));
    // Free shipping threshold'u CartService'in okuyabileceği şekilde ayrı kaydet
    localStorage.setItem('dp_free_shipping_threshold', String(this.settings.freeShippingThreshold));
    this.saved.set(true);
    setTimeout(() => this.saved.set(false), 3000);
  }
}
