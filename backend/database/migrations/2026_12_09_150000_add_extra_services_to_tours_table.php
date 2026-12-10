<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('tours') && !Schema::hasColumn('tours', 'extra_services')) {
            Schema::table('tours', function (Blueprint $table) {
                $table->json('extra_services')->nullable()->after('exclusions');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('tours') && Schema::hasColumn('tours', 'extra_services')) {
            Schema::table('tours', function (Blueprint $table) {
                $table->dropColumn('extra_services');
            });
        }
    }
};
