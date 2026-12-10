<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('tours')) {
            Schema::table('tours', function (Blueprint $table) {
                if (!Schema::hasColumn('tours', 'group_size_min')) {
                    $table->unsignedInteger('group_size_min')->default(1)->after('duration_nights');
                }
                if (!Schema::hasColumn('tours', 'package_options')) {
                    $table->json('package_options')->nullable()->after('extra_services');
                }
                if (!Schema::hasColumn('tours', 'brochure_url')) {
                    $table->string('brochure_url', 500)->nullable()->after('cover_image');
                }
            });
        }

        if (Schema::hasTable('bookings') && !Schema::hasColumn('bookings', 'selected_option')) {
            Schema::table('bookings', function (Blueprint $table) {
                $table->json('selected_option')->nullable()->after('batch_id');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('bookings') && Schema::hasColumn('bookings', 'selected_option')) {
            Schema::table('bookings', function (Blueprint $table) {
                $table->dropColumn('selected_option');
            });
        }

        if (Schema::hasTable('tours')) {
            Schema::table('tours', function (Blueprint $table) {
                $drop = [];
                foreach (['group_size_min', 'package_options', 'brochure_url'] as $col) {
                    if (Schema::hasColumn('tours', $col)) {
                        $drop[] = $col;
                    }
                }
                if (!empty($drop)) {
                    $table->dropColumn($drop);
                }
            });
        }
    }
};
