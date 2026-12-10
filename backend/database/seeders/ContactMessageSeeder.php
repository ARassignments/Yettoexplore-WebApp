<?php

namespace Database\Seeders;

use App\Models\ContactMessage;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class ContactMessageSeeder extends Seeder
{
    public function run(): void
    {
        if (ContactMessage::count() > 0) {
            return;
        }

        $items = [
            [
                'title' => 'Mr',
                'first_name' => 'Daniel',
                'last_name' => 'Tan',
                'email' => 'daniel.tan@example.com',
                'phone' => '+60 12 448 9021',
                'country' => 'Malaysia',
                'subject' => 'Custom Family Package for Hunza & Skardu',
                'message' => 'Hi YettoExplore team, we are a family of 6 planning an 8-day trip in October. Could you share private transport options and child pricing?',
                'newsletter_opt_in' => true,
                'status' => 'new',
                'created_at' => Carbon::now()->subHours(5),
            ],
            [
                'title' => 'Ms',
                'first_name' => 'Amina',
                'last_name' => 'Siddiqui',
                'email' => 'amina.siddiqui@example.com',
                'phone' => '+92 301 5544332',
                'country' => 'Pakistan',
                'subject' => 'Corporate Retreat Group Discount',
                'message' => 'Looking to book a 4-day mountain retreat for 18 team members. Please let us know available dates next month and invoice billing options.',
                'newsletter_opt_in' => false,
                'status' => 'read',
                'created_at' => Carbon::now()->subDays(2),
            ],
        ];

        foreach ($items as $item) {
            ContactMessage::create($item);
        }
    }
}
