import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { WishlistService } from '../../services/wishlist.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-wishlist',
  standalone: true,
  imports: [CommonModule, RouterLink],
  styles: [`
    .wl-hero {
      background: linear-gradient(135deg, #111827 0%, #1f2937 60%, #2d1b18 100%);
      padding: 130px 0 46px;
      color: #ffffff;
    }

    .wl-card {
      background: #ffffff;
      border: 1px solid #e5e7eb;
      border-radius: 16px;
      overflow: hidden;
      height: 100%;
      display: flex;
      flex-direction: column;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }

    .wl-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 16px 36px rgba(15, 23, 42, 0.08);
    }

    .wl-thumb {
      position: relative;
      height: 220px;
      background: #f1f5f9;
      overflow: hidden;
    }

    .wl-thumb img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
      transition: transform 0.35s ease;
    }

    .wl-card:hover .wl-thumb img {
      transform: scale(1.04);
    }

    .wl-heart-btn {
      position: absolute;
      top: 12px;
      right: 12px;
      width: 38px;
      height: 38px;
      border-radius: 50%;
      border: none;
      background: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.16);
      cursor: pointer;
      transition: transform 0.15s ease;
    }

    .wl-heart-btn:hover {
      transform: scale(1.08);
    }

    .wl-offer-badge {
      position: absolute;
      top: 12px;
      left: 12px;
      padding: 4px 10px;
      border-radius: 999px;
      background: #fd4621;
      color: #ffffff;
      font-size: 12px;
      font-weight: 700;
    }

    .wl-body {
      padding: 18px;
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
    }

    .wl-title {
      font-size: 17px;
      font-weight: 700;
      color: #111827;
      margin-bottom: 8px;
      line-height: 1.35;
      text-decoration: none;
      display: block;
    }

    .wl-title:hover {
      color: #fd4621;
    }

    .wl-sync-banner {
      background: #fff7ed;
      border: 1px solid #fed7aa;
      border-radius: 12px;
      padding: 14px 18px;
    }

    .wl-card.is-discontinued .wl-thumb img {
      filter: grayscale(100%) contrast(0.9);
      opacity: 0.72;
    }

    .wl-card.is-discontinued .wl-body {
      opacity: 0.62;
    }

    .wl-discontinued-ribbon {
      position: absolute;
      top: 24px;
      left: -42px;
      width: 176px;
      padding: 6px 0;
      background: linear-gradient(135deg, #FD4621 0%, #EA580C 100%);
      border-top: 1px solid rgba(255, 255, 255, 0.4);
      border-bottom: 1px solid rgba(255, 255, 255, 0.4);
      color: #ffffff;
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      text-align: center;
      transform: rotate(-40deg);
      box-shadow: 0 6px 18px rgba(253, 70, 33, 0.35);
      z-index: 6;
      pointer-events: none;
    }

    .wl-shimmer {
      background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
      background-size: 200% 100%;
      animation: wlShimmer 1.4s ease-in-out infinite;
      border-radius: 8px;
    }

    @keyframes wlShimmer {
      0% { background-position: 200% 0; }
      100% { background-position: -200% 0; }
    }

    .wl-coming-countdown {
      position: absolute;
      left: 10px;
      right: 10px;
      bottom: 10px;
      z-index: 5;
      padding: 5px 10px;
      border-radius: 9px;
      background: rgba(15, 23, 42, 0.8);
      backdrop-filter: blur(8px);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      pointer-events: none;
    }

    .wl-coming-countdown strong {
      color: #fbbf24;
      font-variant-numeric: tabular-nums;
    }
  `],
  template: `
    <div class="wl-hero">
      <div class="container container-1440">
        <div class="d-flex align-items-center justify-content-between flex-wrap gap-3">
          <div>
            <span class="badge rounded-pill mb-2 px-3 py-2" style="background: rgba(253, 70, 33, 0.18); color: #ff8a70;">
              &#9829; Saved Collection
            </span>
            <h1 class="fw-bold mb-1 text-white" style="font-size: clamp(26px, 3vw, 38px);">My Favourite Tours</h1>
            <p class="mb-0" style="color: rgba(255,255,255,0.72);">
              {{ tours().length }} {{ tours().length === 1 ? 'tour' : 'tours' }} saved for your upcoming trips
            </p>
          </div>
          <a routerLink="/tours" class="togo-btn-primary py-2 px-4">
            Explore More Tours
          </a>
        </div>
      </div>
    </div>

    <div class="container container-1440 py-5">
      <!-- Guest Sync Notice -->
      <div *ngIf="!auth.isAuthenticated() && tours().length > 0"
           class="wl-sync-banner d-flex align-items-center justify-content-between flex-wrap gap-3 mb-4">
        <div class="d-flex align-items-center gap-2">
          <span style="font-size: 20px;">&#9829;</span>
          <div class="fs-14 text-dark">
            <strong>Saved on this device.</strong> Sign in to sync your favourite tours across all your devices.
          </div>
        </div>
        <a routerLink="/auth" class="btn btn-sm btn-dark rounded-pill px-4 fw-semibold">Sign In &amp; Sync</a>
      </div>

      <!-- Shimmer Loading Skeletons -->
      <div *ngIf="loading()" class="row g-4">
        <div class="col-xl-3 col-lg-4 col-md-6" *ngFor="let sk of [1, 2, 3, 4]">
          <div class="wl-card">
            <div class="wl-shimmer" style="height: 220px; border-radius: 16px 16px 0 0;"></div>
            <div class="wl-body">
              <div class="wl-shimmer mb-2" style="height: 12px; width: 45%;"></div>
              <div class="wl-shimmer mb-2" style="height: 16px; width: 90%;"></div>
              <div class="wl-shimmer mb-3" style="height: 12px; width: 65%;"></div>
              <div class="mt-auto pt-3 border-top d-flex justify-content-between align-items-center">
                <div class="wl-shimmer" style="height: 18px; width: 40%;"></div>
                <div class="wl-shimmer" style="height: 30px; width: 85px; border-radius: 999px;"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Empty State -->
      <div *ngIf="!loading() && tours().length === 0" class="text-center py-5">
        <div class="bg-white border rounded-4 p-5 mx-auto shadow-sm" style="max-width: 520px;">
          <div class="mb-3" style="font-size: 42px; color: #fd4621;">&#9825;</div>
          <h4 class="fw-bold text-dark mb-2">No Favourite Tours Yet</h4>
          <p class="text-muted fs-14 mb-4">
            Tap the heart icon on any tour package to save it here and compare itineraries anytime.
          </p>
          <a routerLink="/tours" class="togo-btn-primary py-2 px-4">Browse Tour Packages</a>
        </div>
      </div>

      <!-- Saved Tours Grid -->
      <div *ngIf="!loading() && tours().length > 0" class="row g-4">
        <div class="col-xl-3 col-lg-4 col-md-6" *ngFor="let t of tours()">
          <div class="wl-card" [class.is-discontinued]="t.status === 'discontinued'">
            <div class="wl-thumb">
              <a [routerLink]="['/tours', t.slug]" class="d-block w-100 h-100">
                <img [src]="t.cover_image || 'assets/user/img/tour/tour-1.jpg'" [alt]="t.title" loading="lazy">
              </a>
              <div *ngIf="t.status === 'discontinued'" class="wl-discontinued-ribbon">
                <span>Discontinued</span>
              </div>
              <div *ngIf="t.status === 'coming_soon'" class="wl-coming-countdown">
                <span>Launches in</span>
                <strong>{{ getCountdownText(t) }}</strong>
              </div>
              <span *ngIf="t.status === 'coming_soon'" class="wl-offer-badge" style="background: #4f46e5;">Coming Soon</span>
              <span *ngIf="t.status === 'sold_out'" class="wl-offer-badge" style="background: #dc2626;">Sold Out</span>
              <span *ngIf="t.status === 'active' && discountPercent(t) > 0" class="wl-offer-badge">{{ discountPercent(t) }}% off</span>
              <button type="button" class="wl-heart-btn" (click)="removeTour(t.id)" title="Remove from favourites">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 22 22" fill="#FD4621">
                  <path d="M7.10417 3.20831C4.69943 3.20831 2.75 5.27958 2.75 7.83461C2.75 12.9479 11 18.7916 11 18.7916C11 18.7916 19.25 12.9479 19.25 7.83461C19.25 4.66925 17.3006 3.20831 14.8958 3.20831C13.1908 3.20831 11.7147 4.24958 11 5.76627C10.2853 4.24958 8.8092 3.20831 7.10417 3.20831Z"
                        stroke="#FD4621" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </div>
            <div class="wl-body">
              <div class="d-flex align-items-center gap-2 fs-12 text-muted mb-2">
                <span class="fw-semibold" style="color: #fd4621;">&#9733; {{ (t.reviews_count > 0 ? t.rating : 0) | number:'1.1-1' }}</span>
                <span>({{ t.reviews_count || 0 }})</span>
                <span>&bull;</span>
                <span class="text-truncate">{{ t.destination?.name || 'Explore' }}</span>
              </div>
              <a [routerLink]="['/tours', t.slug]" class="wl-title">{{ t.title }}</a>
              <div class="fs-13 text-muted mb-3">
                {{ t.duration_days }} days / {{ t.duration_nights }} nights &bull; Max {{ t.group_size_max || 20 }} pax
              </div>
              <div class="mt-auto pt-3 border-top d-flex align-items-center justify-content-between">
                <div>
                  <span class="fs-11 text-muted d-block">from</span>
                  <span class="fw-bold text-dark fs-16">\${{ (t.discount_price || t.base_price) | number }}</span>
                  <span class="fs-12 text-muted">/person</span>
                </div>
                <a [routerLink]="['/tours', t.slug]" class="btn btn-sm btn-outline-dark rounded-pill px-3 fw-semibold">
                  View Tour
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class WishlistComponent implements OnInit, OnDestroy {
  tours = signal<any[]>([]);
  loading = signal<boolean>(true);
  nowMs = signal<number>(Date.now());
  private countdownInterval: any = null;

  constructor(public wishlist: WishlistService, public auth: AuthService) {}

  ngOnInit(): void {
    this.countdownInterval = setInterval(() => this.nowMs.set(Date.now()), 1000);
    this.fetchSaved();
  }

  ngOnDestroy(): void {
    if (this.countdownInterval) clearInterval(this.countdownInterval);
  }

  getCountdownText(t: any): string {
    if (!t?.launch_at) return 'Launching Soon';
    const target = new Date(t.launch_at).getTime();
    if (Number.isNaN(target)) return 'Launching Soon';
    const diff = target - this.nowMs();
    if (diff <= 0) return 'Launching Soon';
    const totalSec = Math.floor(diff / 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(Math.floor(totalSec / 86400))}d : ${pad(Math.floor((totalSec % 86400) / 3600))}h : ${pad(Math.floor((totalSec % 3600) / 60))}m : ${pad(totalSec % 60)}s`;
  }

  fetchSaved(): void {
    this.loading.set(true);
    this.wishlist.loadFavouriteTours().subscribe(list => {
      this.tours.set(list);
      this.loading.set(false);
    });
  }

  removeTour(tourId: number): void {
    this.wishlist.toggle(tourId);
    this.tours.update(list => list.filter(t => Number(t.id) !== Number(tourId)));
  }

  discountPercent(t: any): number {
    const base = Number(t?.base_price || 0);
    const disc = Number(t?.discount_price || 0);
    if (base > 0 && disc > 0 && disc < base) {
      return Math.round(((base - disc) / base) * 100);
    }
    return 0;
  }
}
