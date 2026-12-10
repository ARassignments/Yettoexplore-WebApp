<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. tour_itineraries
        if (Schema::hasTable('tour_itineraries') && !Schema::hasColumn('tour_itineraries', 'agency_id')) {
            Schema::table('tour_itineraries', function (Blueprint $table) {
                $table->foreignId('agency_id')
                    ->nullable()
                    ->after('id')
                    ->constrained('agencies')
                    ->cascadeOnDelete();
                $table->index('agency_id', 'idx_tour_itineraries_agency_id');
            });

            $tourAgencyMap = DB::table('tours')->pluck('agency_id', 'id');
            foreach ($tourAgencyMap as $tourId => $agencyId) {
                if ($agencyId) {
                    DB::table('tour_itineraries')
                        ->where('tour_id', $tourId)
                        ->update(['agency_id' => $agencyId]);
                }
            }
        }

        // 2. tour_batches
        if (Schema::hasTable('tour_batches') && !Schema::hasColumn('tour_batches', 'agency_id')) {
            Schema::table('tour_batches', function (Blueprint $table) {
                $table->foreignId('agency_id')
                    ->nullable()
                    ->after('id')
                    ->constrained('agencies')
                    ->cascadeOnDelete();
                $table->index('agency_id', 'idx_tour_batches_agency_id');
            });

            $tourAgencyMap = DB::table('tours')->pluck('agency_id', 'id');
            foreach ($tourAgencyMap as $tourId => $agencyId) {
                if ($agencyId) {
                    DB::table('tour_batches')
                        ->where('tour_id', $tourId)
                        ->update(['agency_id' => $agencyId]);
                }
            }
        }

        // 3. booking_passengers
        if (Schema::hasTable('booking_passengers') && !Schema::hasColumn('booking_passengers', 'agency_id')) {
            Schema::table('booking_passengers', function (Blueprint $table) {
                $table->foreignId('agency_id')
                    ->nullable()
                    ->after('id')
                    ->constrained('agencies')
                    ->cascadeOnDelete();
                $table->index('agency_id', 'idx_booking_passengers_agency_id');
            });

            $bookingAgencyMap = DB::table('bookings')->pluck('agency_id', 'id');
            foreach ($bookingAgencyMap as $bookingId => $agencyId) {
                if ($agencyId) {
                    DB::table('booking_passengers')
                        ->where('booking_id', $bookingId)
                        ->update(['agency_id' => $agencyId]);
                }
            }
        }

        // 4. hotel_rooms
        if (Schema::hasTable('hotel_rooms') && !Schema::hasColumn('hotel_rooms', 'agency_id')) {
            Schema::table('hotel_rooms', function (Blueprint $table) {
                $table->foreignId('agency_id')
                    ->nullable()
                    ->after('id')
                    ->constrained('agencies')
                    ->cascadeOnDelete();
                $table->index('agency_id', 'idx_hotel_rooms_agency_id');
            });

            $hotelAgencyMap = DB::table('hotels')->pluck('agency_id', 'id');
            foreach ($hotelAgencyMap as $hotelId => $agencyId) {
                if ($agencyId) {
                    DB::table('hotel_rooms')
                        ->where('hotel_id', $hotelId)
                        ->update(['agency_id' => $agencyId]);
                }
            }
        }

        // 5. hotel_quotas
        if (Schema::hasTable('hotel_quotas') && !Schema::hasColumn('hotel_quotas', 'agency_id')) {
            Schema::table('hotel_quotas', function (Blueprint $table) {
                $table->foreignId('agency_id')
                    ->nullable()
                    ->after('id')
                    ->constrained('agencies')
                    ->cascadeOnDelete();
                $table->index('agency_id', 'idx_hotel_quotas_agency_id');
            });

            $roomAgencyMap = DB::table('hotel_rooms')->pluck('agency_id', 'id');
            foreach ($roomAgencyMap as $roomId => $agencyId) {
                if ($agencyId) {
                    DB::table('hotel_quotas')
                        ->where('hotel_room_id', $roomId)
                        ->update(['agency_id' => $agencyId]);
                }
            }
        }

        // 6. contact_messages (nullable agency_id for tour-specific enquiries)
        if (Schema::hasTable('contact_messages') && !Schema::hasColumn('contact_messages', 'agency_id')) {
            Schema::table('contact_messages', function (Blueprint $table) {
                $table->foreignId('agency_id')
                    ->nullable()
                    ->after('id')
                    ->constrained('agencies')
                    ->nullOnDelete();
                $table->index('agency_id', 'idx_contact_messages_agency_id');
            });
        }
    }

    public function down(): void
    {
        $tables = [
            'contact_messages' => 'idx_contact_messages_agency_id',
            'hotel_quotas' => 'idx_hotel_quotas_agency_id',
            'hotel_rooms' => 'idx_hotel_rooms_agency_id',
            'booking_passengers' => 'idx_booking_passengers_agency_id',
            'tour_batches' => 'idx_tour_batches_agency_id',
            'tour_itineraries' => 'idx_tour_itineraries_agency_id',
        ];

        foreach ($tables as $tableName => $indexName) {
            if (Schema::hasTable($tableName) && Schema::hasColumn($tableName, 'agency_id')) {
                Schema::table($tableName, function (Blueprint $table) use ($indexName) {
                    $table->dropForeign(['agency_id']);
                    $table->dropIndex($indexName);
                    $table->dropColumn('agency_id');
                });
            }
        }
    }
};
