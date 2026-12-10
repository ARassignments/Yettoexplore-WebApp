<?php

namespace Database\Seeders;

use App\Models\Tour;
use App\Models\TourReview;
use Carbon\Carbon;
use Illuminate\Database\Seeder;

class TourReviewSeeder extends Seeder
{
    public function run(): void
    {
        $samples = [
            [
                'reviewer_name' => 'Kevin Lee',
                'reviewer_email' => 'kevin.lee@example.com',
                'reviewer_avatar' => 'assets/user/img/tour/details/user-1.jpg',
                'guide_rating' => 5,
                'service_rating' => 5,
                'transportation_rating' => 5,
                'organization_rating' => 5,
                'title' => 'Unforgettable experience from start to finish',
                'comment' => 'This was an experience to remember. Everything from hotel check-ins to scenic viewpoints was handled seamlessly by our guide. The vehicles were spotless, the pace was comfortable for our whole group, and the local meals were genuinely authentic. I would definitely recommend booking early during peak season.',
                'is_verified_booking' => true,
                'helpful_count' => 14,
                'days_ago' => 12,
            ],
            [
                'reviewer_name' => 'Julia Rim',
                'reviewer_email' => 'julia.rim@example.com',
                'reviewer_avatar' => 'assets/user/img/tour/details/user-2.jpg',
                'guide_rating' => 5,
                'service_rating' => 5,
                'transportation_rating' => 4,
                'organization_rating' => 5,
                'title' => 'Well-organized itinerary with zero hidden costs',
                'comment' => 'Instant confirmation and mobile QR ticket check-in made the whole trip stress-free. Our guide shared deep local knowledge at every stop and gave us plenty of time for photography. Accommodation was clean and cozy with stunning morning views. Highly recommend YettoExplore!',
                'is_verified_booking' => true,
                'helpful_count' => 9,
                'days_ago' => 27,
            ],
            [
                'reviewer_name' => 'Hamza Tariq',
                'reviewer_email' => 'hamza.tariq@example.com',
                'reviewer_avatar' => null,
                'guide_rating' => 5,
                'service_rating' => 4,
                'transportation_rating' => 5,
                'organization_rating' => 4,
                'title' => 'Great value and comfortable transport',
                'comment' => 'Traveled with family and everyone loved the route. Pickup was right on time, the driver was experienced on mountain roads, and the daily breakfast spread was great. Would gladly book another tour package again.',
                'is_verified_booking' => false,
                'helpful_count' => 5,
                'days_ago' => 41,
            ],
        ];

        $tours = Tour::withoutGlobalScopes()->get();

        foreach ($tours as $tour) {
            if (TourReview::where('tour_id', $tour->id)->exists()) {
                continue;
            }

            foreach ($samples as $idx => $s) {
                $overall = round(($s['guide_rating'] + $s['service_rating'] + $s['transportation_rating'] + $s['organization_rating']) / 4, 1);

                TourReview::create([
                    'tour_id' => $tour->id,
                    'agency_id' => $tour->agency_id,
                    'user_id' => null,
                    'reviewer_name' => $s['reviewer_name'],
                    'reviewer_email' => $s['reviewer_email'],
                    'reviewer_avatar' => $s['reviewer_avatar'],
                    'rating' => $overall,
                    'guide_rating' => $s['guide_rating'],
                    'service_rating' => $s['service_rating'],
                    'transportation_rating' => $s['transportation_rating'],
                    'organization_rating' => $s['organization_rating'],
                    'title' => $s['title'],
                    'comment' => $s['comment'],
                    'status' => 'approved',
                    'is_verified_booking' => $s['is_verified_booking'],
                    'helpful_count' => $s['helpful_count'] + ($idx === 0 ? ($tour->id % 5) : 0),
                    'created_at' => Carbon::now()->subDays($s['days_ago'] + ($tour->id % 7)),
                    'updated_at' => Carbon::now()->subDays($s['days_ago'] + ($tour->id % 7)),
                ]);
            }

            TourReview::syncTourRating($tour->id);
        }
    }
}
