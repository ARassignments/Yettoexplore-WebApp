<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('agencies')) {
            Schema::table('agencies', function (Blueprint $table) {
                if (Schema::hasColumn('agencies', 'subscription_plan_id')) {
                    try {
                        $table->dropForeign(['subscription_plan_id']);
                    } catch (\Throwable $e) {
                        // Ignore if foreign key already dropped
                    }
                    $table->dropColumn('subscription_plan_id');
                }
                if (Schema::hasColumn('agencies', 'subscription_tier')) {
                    $table->dropColumn('subscription_tier');
                }
            });
        }

        Schema::dropIfExists('staff_module_access');
        Schema::dropIfExists('subscription_plans');
        Schema::dropIfExists('failed_jobs');
        Schema::dropIfExists('job_batches');
        Schema::dropIfExists('jobs');
    }

    public function down(): void
    {
        // Intentionally left empty; removed unused jobs, staff, and subscription tables.
    }
};
