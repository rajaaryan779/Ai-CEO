<?php
// Goes in database/migrations.
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_ceo_articles', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('slug', 200)->unique();
            $table->string('status', 20);
            $table->text('title');
            $table->longText('html');
            $table->text('seo_title');
            $table->text('meta_description');
            $table->text('focus_keyword');
            $table->string('published_at', 40)->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_ceo_articles');
    }
};
