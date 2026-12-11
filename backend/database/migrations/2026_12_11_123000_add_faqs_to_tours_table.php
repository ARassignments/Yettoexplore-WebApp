<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tours', function (Blueprint $table) {
            if (!Schema::hasColumn('tours', 'faqs')) {
                $table->json('faqs')->nullable()->after('show_cancellation_policy');
            }
            if (!Schema::hasColumn('tours', 'show_faqs')) {
                $table->boolean('show_faqs')->default(true)->after('faqs');
            }
        });
    }

    public function down(): void
    {
        Schema::table('tours', function (Blueprint $table) {
            foreach (['faqs', 'show_faqs'] as $col) {
                if (Schema::hasColumn('tours', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
