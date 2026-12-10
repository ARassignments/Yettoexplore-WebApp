import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { UserRole } from '../../core/models/user.model';

export type AuthMode = 'login' | 'forgot';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.css',
})
export class AuthComponent implements OnInit {
  authMode: AuthMode = 'login';

  loginData = {
    email: '',
    password: '',
  };

  forgotEmail = '';
  isForgotSuccess = false;
  resetData = {
    code: '',
    password: '',
    password_confirmation: '',
  };

  errorMessage = '';
  successMessage = '';
  isLoading = false;
  isGoogleLoading = false;

  get isLoginMode(): boolean {
    return this.authMode === 'login';
  }

  get isForgotMode(): boolean {
    return this.authMode === 'forgot';
  }

  constructor(
    public auth: AuthService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    const mode = this.route.snapshot.queryParams['mode'];
    if (mode === 'forgot') {
      this.authMode = 'forgot';
    }
  }

  setAuthMode(mode: AuthMode): void {
    this.authMode = mode;
    this.errorMessage = '';
    this.successMessage = '';
    this.isForgotSuccess = false;
    this.resetData = { code: '', password: '', password_confirmation: '' };
  }

  setDemoLogin(role: UserRole): void {
    const creds: Record<UserRole, { email: string; pass: string }> = {
      super_admin: { email: 'admin@yettoexplore.com', pass: 'password123' },
      agency_owner: { email: 'agency@yettoexplore.com', pass: 'password123' },
    };

    const target = creds[role];
    this.loginData.email = target.email;
    this.loginData.password = target.pass;
  }

  quickLogin(role: UserRole): void {
    this.setDemoLogin(role);
    this.onLogin();
  }

  onLogin(): void {
    if (!this.loginData.email || !this.loginData.password) {
      this.errorMessage = 'Please enter both email and password';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.auth.login(this.loginData).subscribe({
      next: res => {
        this.isLoading = false;
        const user = res.data?.user || (res as any).user || this.auth.currentUser();
        const userRole = user?.role || 'agency_owner';
        this.successMessage = `Welcome back! Signed in as ${userRole.replace(/_/g, ' ').toUpperCase()}. Redirecting...`;

        setTimeout(() => {
          this.router.navigate(['/dashboard']);
        }, 300);
      },
      error: err => {
        this.isLoading = false;
        this.errorMessage = err?.error?.message || 'Invalid email or password. Please verify your credentials.';
      },
    });
  }

  onGoogleSignIn(): void {
    this.isGoogleLoading = true;
    this.errorMessage = '';
    this.successMessage = '';

    const win = typeof window !== 'undefined' ? (window as any) : null;
    const idToken = win?.__YTE_GOOGLE_ID_TOKEN__ || undefined;

    this.auth.loginWithGoogle(idToken).subscribe({
      next: () => {
        this.isGoogleLoading = false;
        this.successMessage = 'Signed in with Google! Redirecting...';
        setTimeout(() => {
          this.router.navigate(['/dashboard']);
        }, 400);
      },
      error: err => {
        this.isGoogleLoading = false;
        this.errorMessage = err?.error?.message || 'Google Sign-In failed. Please use email and password.';
      },
    });
  }

  onForgotPassword(): void {
    if (!this.forgotEmail) {
      this.errorMessage = 'Please enter your registered email address';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.auth.forgotPassword(this.forgotEmail).subscribe({
      next: res => {
        this.isLoading = false;
        this.isForgotSuccess = true;
        if (res?.dev_reset_code) {
          this.resetData.code = res.dev_reset_code;
        }
        this.successMessage = res?.message || `Verification code sent to ${this.forgotEmail}`;
      },
      error: err => {
        this.isLoading = false;
        this.errorMessage = err?.error?.message || 'Failed to send verification code. Please check your email.';
      },
    });
  }

  onResetPassword(): void {
    if (!this.resetData.code || !this.resetData.password) {
      this.errorMessage = 'Please enter the verification code and new password.';
      return;
    }

    if (this.resetData.password !== this.resetData.password_confirmation) {
      this.errorMessage = 'New passwords do not match.';
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.auth
      .resetPassword({
        email: this.forgotEmail,
        code: this.resetData.code,
        password: this.resetData.password,
        password_confirmation: this.resetData.password_confirmation,
      })
      .subscribe({
        next: res => {
          this.isLoading = false;
          this.loginData.email = this.forgotEmail;
          this.setAuthMode('login');
          this.successMessage = res?.message || 'Password reset successfully! Please sign in with your new password.';
        },
        error: err => {
          this.isLoading = false;
          this.errorMessage = err?.error?.message || 'Invalid or expired verification code.';
        },
      });
  }
}
