import { Component, OnInit, OnDestroy, HostListener, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ContactService } from '../../services/contact.service';
import { TourService } from '../../services/tour.service';

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './contact.html',
  styleUrl: './contact.css',
})
export class Contact implements OnInit, OnDestroy {
  countries = signal<string[]>([
    'Pakistan',
    'Malaysia',
    'United Arab Emirates',
    'United Kingdom',
    'United States',
    'Saudi Arabia',
    'Turkey',
    'Thailand',
    'Singapore',
    'Australia',
  ]);

  readonly titleOptions = ['Mr', 'Mrs', 'Ms', 'Miss', 'Dr', 'Prof'];

  readonly faqs = [
    {
      q: 'How do I book a trip with YettoExplore?',
      a: 'Simply browse our curated tour packages, select your preferred destination and departure batch, fill in traveler details, and confirm securely online.',
    },
    {
      q: 'What if I need to make changes to my booking?',
      a: 'You can request date changes, traveler updates, or cancellations up to 48 hours before departure through our support team or your partner agency.',
    },
    {
      q: 'Does YettoExplore offer support during my trip?',
      a: 'Yes! Our 24/7 trip coordination desk and verified on-ground tour operators stay connected with you via phone and WhatsApp throughout your journey.',
    },
    {
      q: 'Are your trips family-friendly?',
      a: 'Absolutely. We offer dedicated family-friendly itineraries with comfortable hotels, private transport options, and relaxed sightseeing schedules.',
    },
    {
      q: 'Can I customize my travel itinerary?',
      a: 'Yes! Contact our team or any verified YettoExplore agency partner to tailor your hotel category, private 4WD vehicles, and sightseeing pace to your group.',
    },
  ];

  openFaqIndex = signal<number>(0);

  // Angular-owned custom dropdowns (immune to jQuery nice-select)
  openDropdown = signal<'title' | 'country' | null>(null);
  countrySearch = signal<string>('');

  filteredCountries = computed(() => {
    const q = this.countrySearch().trim().toLowerCase();
    if (!q) return this.countries();
    return this.countries().filter(c => c.toLowerCase().includes(q));
  });

  form = {
    title: '',
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    country: '',
    subject: '',
    message: '',
    newsletter_opt_in: false,
    website: '', // Hidden honeypot trap for bots
  };

  fieldErrors = signal<Record<string, string>>({});
  submitting = signal<boolean>(false);
  cooldownSeconds = signal<number>(0);
  errorMessage = signal<string>('');
  successMessage = signal<string>('');
  submittedRef = signal<string>('');

  private cooldownTimer: any = null;

  readonly officeMapUrl =
    'https://www.google.com/maps/search/?api=1&query=54B+Jalan+Bukit+Bintang+55100+Kuala+Lumpur+Malaysia';

  constructor(
    private route: ActivatedRoute,
    private contactService: ContactService,
    private tourService: TourService
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      if (params['subject']) {
        this.form.subject = String(params['subject']).slice(0, 180);
      }
    });

    this.tourService.getCountries().subscribe({
      next: res => {
        const names = (res?.data || [])
          .map((c: any) => String(c.name || '').trim())
          .filter(Boolean);
        if (names.length > 0) {
          const merged = Array.from(new Set([...names, ...this.countries()])).sort((a, b) =>
            a.localeCompare(b)
          );
          this.countries.set(merged);
        }
      },
      error: () => {},
    });
  }

  ngOnDestroy(): void {
    if (this.cooldownTimer) {
      clearInterval(this.cooldownTimer);
    }
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.openDropdown()) {
      this.openDropdown.set(null);
    }
  }

  toggleDropdown(which: 'title' | 'country', event: Event): void {
    event.stopPropagation();
    const next = this.openDropdown() === which ? null : which;
    this.openDropdown.set(next);
    if (next === 'country') {
      this.countrySearch.set('');
    }
  }

  selectTitle(t: string, event: Event): void {
    event.stopPropagation();
    this.form.title = t;
    this.clearFieldError('title');
    this.openDropdown.set(null);
  }

  selectCountry(c: string, event: Event): void {
    event.stopPropagation();
    this.form.country = c;
    this.clearFieldError('country');
    this.openDropdown.set(null);
  }

  clearFieldError(field: string): void {
    if (!this.fieldErrors()[field]) return;
    this.fieldErrors.update(curr => {
      const next = { ...curr };
      delete next[field];
      return next;
    });
  }

  toggleFaq(idx: number): void {
    this.openFaqIndex.set(this.openFaqIndex() === idx ? -1 : idx);
  }

  scrollToForm(): void {
    const el = document.getElementById('contact-form-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  private hasUnsafePattern(val: string): boolean {
    if (!val) return false;
    const patterns = [
      /<\s*script\b/i,
      /javascript\s*:/i,
      /on(?:error|load|click|mouseover|focus)\s*=/i,
      /\bunion\s+(?:all\s+)?select\b/i,
      /\b(?:drop|truncate|alter)\s+(?:table|database)\b/i,
      /\b(?:insert\s+into|delete\s+from|update\s+\w+\s+set)\b/i,
      /(?:'|")\s*(?:or|and)\s+(?:'?\d+'?\s*=\s*'?\d+'?|true)/i,
      /;\s*(?:drop|delete|insert|update|select|exec|xp_)\b/i,
      /\/\*.*?\*\//s,
    ];
    return patterns.some(re => re.test(val));
  }

  private validateForm(): boolean {
    const errors: Record<string, string> = {};
    const nameRegex = /^[\p{L}\s\-'.]+$/u;
    const phoneRegex = /^[+\d\s\-()]+$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (!this.form.title || !this.titleOptions.includes(this.form.title)) {
      errors['title'] = 'Please select a title.';
    }

    const fn = this.form.first_name.trim();
    if (!fn || fn.length < 2) {
      errors['first_name'] = 'First name must be at least 2 characters.';
    } else if (fn.length > 80 || !nameRegex.test(fn) || this.hasUnsafePattern(fn)) {
      errors['first_name'] = 'First name may only contain letters, spaces, hyphens, or apostrophes.';
    }

    const ln = this.form.last_name.trim();
    if (!ln || ln.length < 2) {
      errors['last_name'] = 'Last name must be at least 2 characters.';
    } else if (ln.length > 80 || !nameRegex.test(ln) || this.hasUnsafePattern(ln)) {
      errors['last_name'] = 'Last name may only contain letters, spaces, hyphens, or apostrophes.';
    }

    const em = this.form.email.trim();
    if (!em || !emailRegex.test(em) || em.length > 160) {
      errors['email'] = 'Please enter a valid email address.';
    }

    if (!this.form.country) {
      errors['country'] = 'Please select your country.';
    }

    const ph = this.form.phone.trim();
    if (ph && (ph.length < 7 || ph.length > 25 || !phoneRegex.test(ph))) {
      errors['phone'] = 'Phone must be 7–25 characters (digits, +, spaces, or hyphens only).';
    }

    const sub = this.form.subject.trim();
    if (sub && (sub.length > 180 || this.hasUnsafePattern(sub))) {
      errors['subject'] = 'Subject contains disallowed characters or exceeds 180 characters.';
    }

    const msg = this.form.message.trim();
    if (!msg || msg.length < 10) {
      errors['message'] = 'Message must be at least 10 characters.';
    } else if (msg.length > 2000) {
      errors['message'] = 'Message cannot exceed 2000 characters.';
    } else if (this.hasUnsafePattern(msg)) {
      errors['message'] = 'Message contains disallowed characters or unsafe code patterns.';
    }

    this.fieldErrors.set(errors);
    return Object.keys(errors).length === 0;
  }

  private startCooldown(seconds: number): void {
    this.cooldownSeconds.set(seconds);
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
    this.cooldownTimer = setInterval(() => {
      const next = this.cooldownSeconds() - 1;
      this.cooldownSeconds.set(Math.max(0, next));
      if (next <= 0) {
        clearInterval(this.cooldownTimer);
        this.cooldownTimer = null;
      }
    }, 1000);
  }

  onSubmit(): void {
    if (this.submitting() || this.cooldownSeconds() > 0) return;

    this.errorMessage.set('');
    this.successMessage.set('');

    if (!this.validateForm()) {
      this.errorMessage.set('Please fix the highlighted fields below.');
      return;
    }

    this.submitting.set(true);

    this.contactService
      .submitContact({
        title: this.form.title,
        first_name: this.form.first_name.trim(),
        last_name: this.form.last_name.trim(),
        email: this.form.email.trim(),
        phone: this.form.phone.trim() || undefined,
        country: this.form.country,
        subject: this.form.subject.trim() || undefined,
        message: this.form.message.trim(),
        newsletter_opt_in: this.form.newsletter_opt_in,
        website: this.form.website,
      })
      .subscribe({
        next: res => {
          this.submitting.set(false);
          if (res?.success) {
            this.successMessage.set(
              res.message || 'Thank you! Your message has been sent successfully.'
            );
            this.submittedRef.set(res.data?.reference || '');
            this.fieldErrors.set({});
            this.form = {
              title: '',
              first_name: '',
              last_name: '',
              email: '',
              phone: '',
              country: '',
              subject: '',
              message: '',
              newsletter_opt_in: false,
              website: '',
            };
            this.startCooldown(10);
          }
        },
        error: err => {
          this.submitting.set(false);
          if (err?.status === 429) {
            this.errorMessage.set(
              err?.error?.message || 'Too many requests. Please wait a few minutes and try again.'
            );
            this.startCooldown(30);
            return;
          }
          if (err?.error?.errors && typeof err.error.errors === 'object') {
            const mapped: Record<string, string> = {};
            for (const [key, val] of Object.entries(err.error.errors)) {
              if (Array.isArray(val) && val.length > 0) {
                mapped[key] = String(val[0]);
              }
            }
            this.fieldErrors.set(mapped);
          }
          this.errorMessage.set(
            err?.error?.message || 'Failed to send your message. Please check your inputs and try again.'
          );
        },
      });
  }
}
