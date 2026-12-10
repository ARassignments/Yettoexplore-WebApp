<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contact_messages', function (Blueprint $table) {
            $table->id();
            $table->string('title', 20)->nullable();
            $table->string('first_name', 80);
            $table->string('last_name', 80);
            $table->string('email', 160)->index();
            $table->string('phone', 40)->nullable();
            $table->string('country', 100)->nullable();
            $table->string('subject', 200)->nullable();
            $table->text('message');
            $table->boolean('newsletter_opt_in')->default(false);
            $table->string('status', 20)->default('new')->index(); // new, read, replied, archived
            $table->text('admin_notes')->nullable();
            $table->timestamp('replied_at')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->timestamps();

            $table->index(['status', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contact_messages');
    }
};
