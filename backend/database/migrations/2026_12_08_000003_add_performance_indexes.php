<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add composite indexes matching the most frequent API filter, sort, and tenant-scope queries.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->index(['role', 'agency_id', 'is_active'], 'idx_users_role_agency_active');
        });

        Schema::table('tours', function (Blueprint $table) {
            $table->index(['agency_id', 'status'], 'idx_tours_agency_status');
            $table->index(['status', 'is_featured', 'rating'], 'idx_tours_status_featured_rating');
            $table->index(['destination_id', 'status'], 'idx_tours_dest_status');
            $table->index(['category', 'status'], 'idx_tours_cat_status');
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->index(['agency_id', 'status', 'payment_status'], 'idx_bookings_agency_status_pay');
            $table->index(['payment_status', 'agency_id'], 'idx_bookings_pay_agency');
            $table->index(['user_id', 'created_at'], 'idx_bookings_user_created');
        });

        Schema::table('destinations', function (Blueprint $table) {
            $table->index(['country_id', 'is_featured'], 'idx_destinations_country_featured');
        });

        Schema::table('cities', function (Blueprint $table) {
            $table->index(['country_id', 'is_active'], 'idx_cities_country_active');
        });

        Schema::table('hotels', function (Blueprint $table) {
            $table->index(['agency_id', 'status'], 'idx_hotels_agency_status');
        });

        Schema::table('flights', function (Blueprint $table) {
            $table->index(['agency_id', 'status'], 'idx_flights_agency_status');
        });

        Schema::table('vehicles', function (Blueprint $table) {
            $table->index(['agency_id', 'status'], 'idx_vehicles_agency_status');
        });

        Schema::table('invoices', function (Blueprint $table) {
            $table->index(['agency_id', 'status'], 'idx_invoices_agency_status');
        });

        Schema::table('coupons', function (Blueprint $table) {
            $table->index(['agency_id', 'is_active'], 'idx_coupons_agency_active');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->dropIndex('idx_users_role_agency_active'));
        Schema::table('tours', function (Blueprint $t) {
            $t->dropIndex('idx_tours_agency_status');
            $t->dropIndex('idx_tours_status_featured_rating');
            $t->dropIndex('idx_tours_dest_status');
            $t->dropIndex('idx_tours_cat_status');
        });
        Schema::table('bookings', function (Blueprint $t) {
            $t->dropIndex('idx_bookings_agency_status_pay');
            $t->dropIndex('idx_bookings_pay_agency');
            $t->dropIndex('idx_bookings_user_created');
        });
        Schema::table('destinations', fn (Blueprint $t) => $t->dropIndex('idx_destinations_country_featured'));
        Schema::table('cities', fn (Blueprint $t) => $t->dropIndex('idx_cities_country_active'));
        Schema::table('hotels', fn (Blueprint $t) => $t->dropIndex('idx_hotels_agency_status'));
        Schema::table('flights', fn (Blueprint $t) => $t->dropIndex('idx_flights_agency_status'));
        Schema::table('vehicles', fn (Blueprint $t) => $t->dropIndex('idx_vehicles_agency_status'));
        Schema::table('invoices', fn (Blueprint $t) => $t->dropIndex('idx_invoices_agency_status'));
        Schema::table('coupons', fn (Blueprint $t) => $t->dropIndex('idx_coupons_agency_active'));
    }
};
