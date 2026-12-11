<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE `tours` MODIFY COLUMN `status` ENUM('draft', 'active', 'coming_soon', 'sold_out', 'discontinued', 'archived') NOT NULL DEFAULT 'active'");

        Schema::table('tours', function (Blueprint $table) {
            if (!Schema::hasColumn('tours', 'launch_at')) {
                $table->timestamp('launch_at')->nullable()->after('status');
            }
        });
    }

    public function down(): void
    {
        Schema::table('tours', function (Blueprint $table) {
            if (Schema::hasColumn('tours', 'launch_at')) {
                $table->dropColumn('launch_at');
            }
        });

        DB::table('tours')->where('status', 'coming_soon')->update(['status' => 'draft']);
        DB::statement("ALTER TABLE `tours` MODIFY COLUMN `status` ENUM('draft', 'active', 'sold_out', 'discontinued', 'archived') NOT NULL DEFAULT 'active'");
    }
};
