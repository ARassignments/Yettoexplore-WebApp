<?php

use App\Http\Controllers\Api\V1\AdminDashboardController;
use App\Http\Controllers\Api\V1\AgencyDashboardController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\BookingController;
use App\Http\Controllers\Api\V1\CityController;
use App\Http\Controllers\Api\V1\ContactMessageController;
use App\Http\Controllers\Api\V1\CountryController;
use App\Http\Controllers\Api\V1\DestinationController;
use App\Http\Controllers\Api\V1\InvoiceController;
use App\Http\Controllers\Api\V1\PlatformSettingController;
use App\Http\Controllers\Api\V1\ReviewController;
use App\Http\Controllers\Api\V1\SupportTicketController;
use App\Http\Controllers\Api\V1\SystemMaintenanceController;
use App\Http\Controllers\Api\V1\TourController;
use App\Http\Controllers\Api\V1\WishlistController;
use App\Http\Middleware\CheckTenantLocked;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes - V1 (Yet To Explore Multi-Tenant Travel SaaS)
|--------------------------------------------------------------------------
*/

Route::middleware('throttle:api')->prefix('v1')->group(function () {

    // --- Public Authentication Routes (Super Admin & Agency Owner Login, Rate-Limited) ---
    Route::middleware('throttle:auth-strict')->prefix('auth')->group(function () {
        Route::post('/register', [AuthController::class, 'register']);
        Route::post('/login', [AuthController::class, 'login']);
        Route::post('/google', [AuthController::class, 'google']);
        Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
        Route::post('/reset-password', [AuthController::class, 'resetPassword']);
    });

    // --- Public Tour Discovery, Countries, Cities & Destinations ---
    Route::get('/countries', [CountryController::class, 'index']);
    Route::get('/cities', [CityController::class, 'index']);
    Route::get('/destinations', [DestinationController::class, 'index']);
    Route::prefix('tours')->group(function () {
        Route::get('/', [TourController::class, 'index']);
        Route::get('/featured', [TourController::class, 'featured']);
        Route::get('/destinations', [TourController::class, 'destinations']);
        Route::get('/{slugOrId}/reviews', [ReviewController::class, 'indexByTour']);
        Route::post('/{slugOrId}/reviews', [ReviewController::class, 'storeForTour']);
        Route::get('/{slugOrId}', [TourController::class, 'show']);
    });
    Route::post('/reviews/{id}/helpful', [ReviewController::class, 'markHelpful']);
    Route::middleware('throttle:contact-strict')->post('/contact', [ContactMessageController::class, 'store']);

    // --- Public Platform Info, Legal Policies & Maintenance Status ---
    Route::get('/system/maintenance-status', [PlatformSettingController::class, 'publicMaintenanceStatus']);
    Route::get('/support-info', [PlatformSettingController::class, 'publicSupportInfo']);
    Route::get('/legal-content', [PlatformSettingController::class, 'publicLegalContent']);
    Route::get('/wishlist/tours', [WishlistController::class, 'publicByIds']);

    // ====================================================
    // AUTHENTICATED ROUTES (Sanctum Token Required)
    // ====================================================
    Route::middleware('auth:sanctum')->group(function () {

        // User profile & session
        Route::prefix('auth')->group(function () {
            Route::get('/me', [AuthController::class, 'me']);
            Route::post('/profile', [AuthController::class, 'updateProfile']);
            Route::post('/change-password', [AuthController::class, 'changePassword']);
            Route::post('/logout', [AuthController::class, 'logout']);
        });

        // Traveler Bookings Engine
        Route::prefix('bookings')->group(function () {
            Route::post('/', [BookingController::class, 'store']);
            Route::post('/initiate', [BookingController::class, 'store']);
            Route::get('/my-bookings', [BookingController::class, 'myBookings']);
            Route::get('/{idOrNumber}', [BookingController::class, 'show']);
            Route::post('/{id}/cancel', [BookingController::class, 'cancel']);
        });

        // Traveler Wishlist / Favourite Tours (Hybrid Guest + DB Sync)
        Route::prefix('wishlist')->group(function () {
            Route::get('/', [WishlistController::class, 'index']);
            Route::post('/toggle', [WishlistController::class, 'toggle']);
            Route::post('/sync', [WishlistController::class, 'sync']);
        });

        // Countries, Cities & Destinations Management (Super Admin & Agency Owner)
        Route::post('/countries', [CountryController::class, 'store']);
        Route::put('/countries/{id}', [CountryController::class, 'update']);
        Route::delete('/countries/{id}', [CountryController::class, 'destroy']);

        Route::post('/cities', [CityController::class, 'store']);
        Route::put('/cities/{id}', [CityController::class, 'update']);
        Route::delete('/cities/{id}', [CityController::class, 'destroy']);

        Route::post('/destinations', [DestinationController::class, 'store']);
        Route::post('/destinations/upload-image', [DestinationController::class, 'uploadImage']);
        Route::put('/destinations/{id}', [DestinationController::class, 'update']);
        Route::delete('/destinations/{id}', [DestinationController::class, 'destroy']);

        // Reviews Management (Super Admin & Agency Owner)
        Route::get('/reviews', [ReviewController::class, 'index']);
        Route::patch('/reviews/{id}/status', [ReviewController::class, 'updateStatus']);
        Route::delete('/reviews/{id}', [ReviewController::class, 'destroy']);

        // Contact Us Messages / Enquiries Management (Super Admin & Agency Owner)
        Route::get('/contact-messages', [ContactMessageController::class, 'index']);
        Route::patch('/contact-messages/{id}', [ContactMessageController::class, 'update']);
        Route::delete('/contact-messages/{id}', [ContactMessageController::class, 'destroy']);

        // Traveler & Agency Support Tickets
        Route::prefix('tickets')->group(function () {
            Route::get('/', [SupportTicketController::class, 'index']);
            Route::post('/', [SupportTicketController::class, 'store']);
            Route::get('/{id}', [SupportTicketController::class, 'show']);
            Route::post('/{id}/reply', [SupportTicketController::class, 'reply']);
            Route::patch('/{id}/close', [SupportTicketController::class, 'close']);
        });

        // Tour Management (Protected by tenant lock)
        Route::middleware(CheckTenantLocked::class)->post('/tours', [TourController::class, 'store']);
        Route::post('/tours/upload-media', [TourController::class, 'uploadMedia']);

        // ====================================================
        // PLATFORM MANAGEMENT REST APIs (Super Admin ONLY)
        // ====================================================
        Route::middleware('super_admin')->prefix('admin')->group(function () {
            Route::get('/stats', [AdminDashboardController::class, 'stats']);

            // Organizations / Agencies Management (DogarX Pattern)
            Route::get('/agencies', [AdminDashboardController::class, 'agencies']);
            Route::post('/agencies', [AdminDashboardController::class, 'createAgency']);
            Route::post('/agencies/{id}/update', [AdminDashboardController::class, 'updateAgency']);
            Route::post('/agencies/{id}/extend-trial', [AdminDashboardController::class, 'extendTrial']);
            Route::delete('/agencies/{id}', [AdminDashboardController::class, 'deleteAgency']);

            // Platform-wide Tours, Bookings & Users
            Route::get('/tours', [AdminDashboardController::class, 'tours']);
            Route::post('/tours', [TourController::class, 'store']);
            Route::put('/tours/{id}', [TourController::class, 'update']);
            Route::delete('/tours/{id}', [TourController::class, 'destroy']);
            Route::post('/tours/{id}/update', [AdminDashboardController::class, 'updateTour']);
            Route::get('/bookings', [AdminDashboardController::class, 'bookings']);
            Route::get('/users', [AdminDashboardController::class, 'users']);
            Route::post('/users/{id}/update', [AdminDashboardController::class, 'updateUser']);

            // Database Migrations, Truncate & Cache Maintenance (cPanel Deployment Helper — Super Admin ONLY)
            Route::get('/migrations/status', [SystemMaintenanceController::class, 'migrationStatus']);
            Route::post('/migrations/run', [SystemMaintenanceController::class, 'runMigrations']);
            Route::post('/cache/clear', [SystemMaintenanceController::class, 'clearCache']);
            Route::get('/tables', [SystemMaintenanceController::class, 'truncatableTables']);
            Route::post('/tables/truncate', [SystemMaintenanceController::class, 'truncateTables']);

            // System Maintenance Mode & Scheduled Downtime (DogarX Pattern)
            Route::get('/maintenance', [PlatformSettingController::class, 'getMaintenance']);
            Route::post('/maintenance', [PlatformSettingController::class, 'updateMaintenance']);
            Route::post('/maintenance/toggle-instant', [PlatformSettingController::class, 'toggleInstantMaintenance']);

            // Platform Support Settings & Legal Policy CMS (DogarX Pattern)
            Route::get('/support-settings', [PlatformSettingController::class, 'getSupportSettings']);
            Route::put('/support-settings', [PlatformSettingController::class, 'updateSupportSettings']);
            Route::get('/legal-settings', [PlatformSettingController::class, 'getLegalSettings']);
            Route::post('/legal-settings', [PlatformSettingController::class, 'updateLegalSettings']);

            // Support Tickets / Help Desk Management (DogarX Pattern)
            Route::get('/tickets', [SupportTicketController::class, 'adminIndex']);
            Route::get('/tickets/{id}', [SupportTicketController::class, 'adminShow']);
            Route::post('/tickets/{id}/reply', [SupportTicketController::class, 'adminReply']);
            Route::patch('/tickets/{id}/status', [SupportTicketController::class, 'adminUpdateStatus']);
            Route::patch('/tickets/{id}/priority', [SupportTicketController::class, 'adminUpdatePriority']);
            Route::delete('/tickets/{id}', [SupportTicketController::class, 'adminDestroy']);
        });

        // ====================================================
        // AGENCY TENANT WORKSPACE (Checked by CheckTenantLocked)
        // ====================================================
        Route::middleware(CheckTenantLocked::class)->prefix('agency')->group(function () {
            Route::get('/stats', [AgencyDashboardController::class, 'stats']);
            Route::get('/bookings', [AgencyDashboardController::class, 'bookings']);
            Route::post('/bookings/{id}/status', [AgencyDashboardController::class, 'updateBookingStatus']);
            Route::get('/tours', [AgencyDashboardController::class, 'tours']);
            Route::post('/tours', [TourController::class, 'store']);
            Route::put('/tours/{id}', [TourController::class, 'update']);
            Route::delete('/tours/{id}', [TourController::class, 'destroy']);

            // Invoices & Billing
            Route::get('/invoices', [InvoiceController::class, 'index']);
            Route::post('/invoices', [InvoiceController::class, 'store']);
            Route::post('/invoices/{id}/mark-paid', [InvoiceController::class, 'markAsPaid']);

            // Free Trial Status Widget (Section 10.5)
            Route::get('/trial-status', function (Request $request) {
                $agency = $request->user()->agency;
                if (!$agency) {
                    return response()->json(['success' => false, 'message' => 'No agency associated'], 404);
                }
                return response()->json([
                    'success' => true,
                    'data' => [
                        'agency_name' => $agency->name,
                        'trial_status' => $agency->trial_status,
                        'trial_ends_at' => $agency->trial_ends_at,
                        'is_permanently_free' => $agency->is_permanently_free,
                        'trial_remaining' => $agency->trialRemaining(),
                    ],
                ]);
            });
        });
    });

    Route::fallback(function () {
        return response()->json([
            'success' => false,
            'code' => 'ENDPOINT_NOT_FOUND',
            'message' => 'Requested API endpoint was not found.',
        ], 404);
    });
});

Route::fallback(function () {
    return response()->json([
        'success' => false,
        'code' => 'ENDPOINT_NOT_FOUND',
        'message' => 'Requested API endpoint was not found.',
    ], 404);
});
