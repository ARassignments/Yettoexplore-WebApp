<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // General API rate limit (anti-scraping / abuse protection)
        RateLimiter::for('api', function (Request $request) {
            return Limit::perMinute(90)->by($request->user()?->id ?: $request->ip());
        });

        // Strict rate limit on authentication & password reset endpoints (anti-brute-force)
        RateLimiter::for('auth-strict', function (Request $request) {
            return Limit::perMinute(10)->by($request->ip());
        });

        // Strict anti-DoS / anti-spam rate limit on Contact Us submissions
        RateLimiter::for('contact-strict', function (Request $request) {
            $email = strtolower(trim((string) $request->input('email', '')));
            return [
                Limit::perMinutes(10, 5)->by('contact-ip:' . $request->ip())->response(function () {
                    return response()->json([
                        'success' => false,
                        'code' => 'RATE_LIMIT_EXCEEDED',
                        'message' => 'Too many enquiries submitted from your network. Please wait a few minutes and try again.',
                    ], 429);
                }),
                Limit::perMinutes(10, 3)->by('contact-email:' . ($email ?: $request->ip()))->response(function () {
                    return response()->json([
                        'success' => false,
                        'code' => 'RATE_LIMIT_EXCEEDED',
                        'message' => 'You have reached the maximum enquiry limit for this email. Please wait a few minutes.',
                    ], 429);
                }),
            ];
        });
    }
}
