<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tour_reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tour_id')->constrained('tours')->cascadeOnDelete();
            $table->foreignId('agency_id')->nullable()->constrained('agencies')->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('reviewer_name', 120);
            $table->string('reviewer_email', 160)->nullable();
            $table->string('reviewer_avatar', 255)->nullable();
            $table->decimal('rating', 2, 1)->default(5.0);
            $table->unsignedTinyInteger('guide_rating')->default(5);
            $table->unsignedTinyInteger('service_rating')->default(5);
            $table->unsignedTinyInteger('transportation_rating')->default(5);
            $table->unsignedTinyInteger('organization_rating')->default(5);
            $table->string('title', 160)->nullable();
            $table->text('comment');
            $table->string('status', 20)->default('approved')->index(); // approved, pending, rejected
            $table->boolean('is_verified_booking')->default(false);
            $table->unsignedInteger('helpful_count')->default(0);
            $table->timestamps();

            $table->index(['tour_id', 'status', 'created_at']);
            $table->index(['agency_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tour_reviews');
    }
};
