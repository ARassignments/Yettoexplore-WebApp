<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tours', function (Blueprint $table) {
            if (!Schema::hasColumn('tours', 'live_guide')) {
                $table->string('live_guide', 150)->nullable()->after('meeting_point');
            }
            if (!Schema::hasColumn('tours', 'mobile_ticket')) {
                $table->string('mobile_ticket', 150)->nullable()->after('live_guide');
            }
            if (!Schema::hasColumn('tours', 'show_highlights')) {
                $table->boolean('show_highlights')->default(true)->after('highlights');
            }
            if (!Schema::hasColumn('tours', 'cancellation_policy')) {
                $table->text('cancellation_policy')->nullable()->after('exclusions');
            }
            if (!Schema::hasColumn('tours', 'show_cancellation_policy')) {
                $table->boolean('show_cancellation_policy')->default(true)->after('cancellation_policy');
            }
        });

        // Reset stale default ratings (e.g. 4.90) on tours that have zero actual reviews
        DB::table('tours')
            ->where(function ($q) {
                $q->where('reviews_count', 0)->orWhereNull('reviews_count');
            })
            ->update(['rating' => 0, 'reviews_count' => 0]);
    }

    public function down(): void
    {
        Schema::table('tours', function (Blueprint $table) {
            foreach (['live_guide', 'mobile_ticket', 'show_highlights', 'cancellation_policy', 'show_cancellation_policy'] as $col) {
                if (Schema::hasColumn('tours', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
