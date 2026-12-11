<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE `tours` MODIFY COLUMN `status` ENUM('draft', 'active', 'sold_out', 'discontinued', 'archived') NOT NULL DEFAULT 'active'");
    }

    public function down(): void
    {
        DB::table('tours')->where('status', 'discontinued')->update(['status' => 'archived']);
        DB::statement("ALTER TABLE `tours` MODIFY COLUMN `status` ENUM('draft', 'active', 'sold_out', 'archived') NOT NULL DEFAULT 'active'");
    }
};
