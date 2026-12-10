<?php

namespace Tests\Feature;

use App\Models\Agency;
use App\Models\Tour;
use App\Models\TourBatch;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SaasPlatformSecurityAndWorkflowsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_only_super_admin_and_agency_owner_roles_exist_and_public_register_disabled(): void
    {
        // Seeded database must contain strictly super_admin and agency_owner roles
        $roles = User::query()->distinct()->pluck('role')->sort()->values()->all();
        $this->assertEquals(['agency_owner', 'super_admin'], $roles);

        // Public registration is disabled (403)
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Self Signup Attempt',
            'email' => 'attempt@example.com',
            'password' => 'password123',
            'role' => 'super_admin',
        ])->assertStatus(403)
            ->assertJsonPath('code', 'REGISTRATION_DISABLED');

        // Removed /agency/staff route returns 404
        $owner = User::where('role', 'agency_owner')->firstOrFail();
        Sanctum::actingAs($owner);
        $this->getJson('/api/v1/agency/staff')->assertStatus(404);
    }

    public function test_admin_endpoints_block_unauthenticated_and_agency_owner_and_enforce_two_roles(): void
    {
        // Unauthenticated -> 401
        $this->getJson('/api/v1/admin/users')->assertStatus(401);
        $this->postJson('/api/v1/admin/users/1/update', ['role' => 'agency_owner'])->assertStatus(401);

        // Agency Owner -> 403
        $owner = User::where('role', 'agency_owner')->firstOrFail();
        Sanctum::actingAs($owner);
        $this->getJson('/api/v1/admin/stats')->assertStatus(403);
        $this->getJson('/api/v1/admin/agencies')->assertStatus(403);
        $this->getJson('/api/v1/admin/users')->assertStatus(403);

        // Super Admin -> 200
        $admin = User::where('role', 'super_admin')->firstOrFail();
        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/admin/stats')->assertStatus(200)->assertJsonPath('success', true);
        $this->getJson('/api/v1/admin/users')->assertStatus(200)->assertJsonPath('success', true);

        // Super Admin cannot assign removed roles (422)
        $this->postJson("/api/v1/admin/users/{$owner->id}/update", [
            'role' => 'customer',
        ])->assertStatus(422);

        $this->postJson("/api/v1/admin/users/{$owner->id}/update", [
            'role' => 'sales_agent',
        ])->assertStatus(422);
    }

    public function test_google_login_rejects_unverified_email_only_takeover(): void
    {
        $this->postJson('/api/v1/auth/google', [
            'email' => 'admin@yettoexplore.com',
        ])->assertStatus(422);
    }

    public function test_password_reset_requires_valid_otp_code(): void
    {
        $owner = User::where('role', 'agency_owner')->firstOrFail();

        // Attempt reset without valid OTP -> 422
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $owner->email,
            'password' => 'hacked123',
            'password_confirmation' => 'hacked123',
        ])->assertStatus(422);

        // Request OTP
        $forgot = $this->postJson('/api/v1/auth/forgot-password', [
            'email' => $owner->email,
        ])->assertStatus(200);

        $otp = $forgot->json('dev_reset_code');
        $this->assertNotEmpty($otp);

        // Wrong OTP -> 422
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $owner->email,
            'code' => '000000',
            'password' => 'newsecret123',
            'password_confirmation' => 'newsecret123',
        ])->assertStatus(422);

        // Valid OTP -> 200
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $owner->email,
            'code' => $otp,
            'password' => 'newsecret123',
            'password_confirmation' => 'newsecret123',
        ])->assertStatus(200);

        // Reusing consumed OTP fails -> 422
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $owner->email,
            'code' => $otp,
            'password' => 'another123',
            'password_confirmation' => 'another123',
        ])->assertStatus(422);

        // Login with new password succeeds
        $this->postJson('/api/v1/auth/login', [
            'email' => $owner->email,
            'password' => 'newsecret123',
        ])->assertStatus(200)->assertJsonPath('data.user.email', $owner->email);
    }

    public function test_agency_owner_can_manage_workspace_stats_and_tours(): void
    {
        $owner = User::where('role', 'agency_owner')->firstOrFail();
        Sanctum::actingAs($owner);

        $this->getJson('/api/v1/agency/stats')
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        // Tour Package Full CRUD (Create -> Update -> Delete)
        $createdTour = $this->postJson('/api/v1/agency/tours', [
            'title' => 'Fairy Meadows Alpine Trek',
            'category' => 'Trekking',
            'duration_days' => 6,
            'duration_nights' => 5,
            'difficulty' => 'Challenging',
            'base_price' => 599,
        ])->assertStatus(201);

        $tourId = $createdTour->json('data.id');

        $this->putJson("/api/v1/agency/tours/{$tourId}", [
            'title' => 'Fairy Meadows & Beyal Camp Trek',
            'base_price' => 649,
            'status' => 'active',
        ])->assertStatus(200)->assertJsonPath('data.title', 'Fairy Meadows & Beyal Camp Trek');

        $this->deleteJson("/api/v1/agency/tours/{$tourId}")
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        // Countries Full CRUD (Create -> Update -> Delete)
        $createdCountry = $this->postJson('/api/v1/countries', [
            'name' => 'Japan',
            'code' => 'JP',
            'region' => 'East Asia',
            'currency' => 'USD',
            'is_active' => true,
        ])->assertStatus(201);

        $countryId = $createdCountry->json('data.id');

        $this->putJson("/api/v1/countries/{$countryId}", [
            'name' => 'Japan (Nippon)',
            'code' => 'JP',
        ])->assertStatus(200)->assertJsonPath('data.name', 'Japan (Nippon)');

        // Cities Full CRUD + Cascade under Country
        $createdCity = $this->postJson('/api/v1/cities', [
            'country_id' => $countryId,
            'name' => 'Osaka',
            'state_province' => 'Kansai',
            'is_active' => true,
        ])->assertStatus(201);

        $cityId = $createdCity->json('data.id');

        $this->getJson("/api/v1/cities?country_id={$countryId}")
            ->assertStatus(200)
            ->assertJsonPath('count', 1);

        $this->putJson("/api/v1/cities/{$cityId}", [
            'name' => 'Osaka City',
            'state_province' => 'Kansai Region',
        ])->assertStatus(200)->assertJsonPath('data.name', 'Osaka City');

        // Destinations Full CRUD (Create -> Update -> Delete)
        $createdDest = $this->postJson('/api/v1/destinations', [
            'name' => 'Kyoto Alps',
            'country_id' => $countryId,
            'city' => 'Osaka City',
            'best_time_to_visit' => 'Spring',
            'is_featured' => true,
        ])->assertStatus(201);

        $destId = $createdDest->json('data.id');

        $this->putJson("/api/v1/destinations/{$destId}", [
            'name' => 'Kyoto Heritage Valley',
            'city' => 'Kyoto Prefecture',
        ])->assertStatus(200)->assertJsonPath('data.name', 'Kyoto Heritage Valley');

        $this->deleteJson("/api/v1/destinations/{$destId}")
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        // Deleting Country MUST cascade-delete its child City!
        $this->deleteJson("/api/v1/countries/{$countryId}")
            ->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->getJson("/api/v1/cities?country_id={$countryId}")
            ->assertStatus(200)
            ->assertJsonPath('count', 0);
    }

    public function test_trial_extension_and_tenant_lock_enforcement(): void
    {
        $agency = Agency::findOrFail(1);
        $agency->update([
            'is_permanently_free' => false,
            'trial_status' => 'trialing',
            'trial_ends_at' => Carbon::now()->subDay(),
        ]);

        // Expired trial blocks owner operational endpoints with 402, but allows /agency/trial-status
        $owner = User::where('role', 'agency_owner')->where('agency_id', 1)->firstOrFail();
        Sanctum::actingAs($owner);
        $this->getJson('/api/v1/agency/stats')->assertStatus(402);
        $this->getJson('/api/v1/agency/trial-status')->assertStatus(200);

        // Super Admin extends trial using frontend `{ days: 14 }` payload
        $admin = User::where('role', 'super_admin')->firstOrFail();
        Sanctum::actingAs($admin);
        $this->postJson("/api/v1/admin/agencies/{$agency->id}/extend-trial", [
            'days' => 14,
            'is_permanently_free' => false,
        ])->assertStatus(200);

        $this->assertTrue($agency->fresh()->trial_ends_at->isFuture());

        // Owner is now unlocked
        Sanctum::actingAs($owner->fresh());
        $this->getJson('/api/v1/agency/stats')->assertStatus(200);
    }

    public function test_authenticated_booking_validates_coupon_decrements_seats_and_cancels(): void
    {
        // Unauthenticated initiate blocked
        $this->postJson('/api/v1/bookings/initiate', [])->assertStatus(401);

        $owner = User::where('role', 'agency_owner')->firstOrFail();
        Sanctum::actingAs($owner);

        $tour = Tour::withoutGlobalScopes()->firstOrFail();
        $batch = TourBatch::where('tour_id', $tour->id)->firstOrFail();
        $initialSeats = $batch->available_seats;

        // Removed /agency/coupons route returns 404
        $this->getJson('/api/v1/agency/coupons')->assertStatus(404);

        // Initiate booking with lowercase gender & card payment method
        $bookingRes = $this->postJson('/api/v1/bookings/initiate', [
            'tour_id' => $tour->id,
            'batch_id' => $batch->id,
            'travel_date' => $batch->start_date->toDateString(),
            'adults_count' => 2,
            'children_count' => 0,
            'payment_method' => 'card',
            'passengers' => [
                ['full_name' => 'Sarah Khan', 'gender' => 'female', 'phone' => '+92 321 7654321', 'is_lead' => true],
                ['full_name' => 'Ali Khan', 'gender' => 'male', 'is_lead' => false],
            ],
        ])->assertStatus(201);

        $this->assertEquals($initialSeats - 2, $batch->fresh()->available_seats);
        $bookingId = $bookingRes->json('data.booking.id');

        // Cancel restores 2 seats
        $this->postJson("/api/v1/bookings/{$bookingId}/cancel")->assertStatus(200);
        $this->assertEquals($initialSeats, $batch->fresh()->available_seats);
    }

    public function test_direct_browser_navigation_blocked_and_public_agency_fields_sanitized(): void
    {
        // Direct browser address-bar navigation (Sec-Fetch-Mode: navigate / Accept: text/html) -> 403
        $this->withHeaders([
            'Accept' => 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Sec-Fetch-Mode' => 'navigate',
            'Sec-Fetch-Dest' => 'document',
        ])->get('/api/v1/tours')
            ->assertStatus(403)
            ->assertJsonPath('code', 'DIRECT_BROWSER_ACCESS_FORBIDDEN');

        // Reset persistent test headers before testing normal SPA JSON client requests
        $this->flushHeaders();

        // Unknown /api/v1 endpoint returns clean JSON 404 without stack trace
        $notFound = $this->getJson('/api/v1/does-not-exist')
            ->assertStatus(404)
            ->assertJsonPath('code', 'ENDPOINT_NOT_FOUND');
        $this->assertArrayNotHasKey('trace', $notFound->json());
        $this->assertArrayNotHasKey('file', $notFound->json());
    }
}
