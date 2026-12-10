<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('invoices') && Schema::hasColumn('invoices', 'corporate_account_id')) {
            Schema::table('invoices', function (Blueprint $table) {
                try {
                    $table->dropForeign(['corporate_account_id']);
                } catch (\Throwable $e) {
                    // Ignore if foreign key was already dropped or doesn't exist
                }
                $table->dropColumn('corporate_account_id');
            });
        }

        Schema::dropIfExists('hotel_quotas');
        Schema::dropIfExists('hotel_rooms');
        Schema::dropIfExists('hotels');
        Schema::dropIfExists('flights');
        Schema::dropIfExists('drivers');
        Schema::dropIfExists('vehicles');
        Schema::dropIfExists('corporate_accounts');
    }

    public function down(): void
    {
        // Intentionally left empty; removed legacy inventory & corporate tables.
    }
};
