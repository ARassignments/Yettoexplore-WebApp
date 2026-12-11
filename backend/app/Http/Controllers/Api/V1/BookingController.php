<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\BookingPassenger;
use App\Models\Tour;
use App\Models\TourBatch;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class BookingController extends Controller
{
    /**
     * Create a new booking with passengers (Authenticated user required; row-level seat lock).
     */
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Authentication is required to create a booking.',
            ], 401);
        }

        // Normalize payment_method & passenger gender casing before validation
        $payload = $request->all();
        if (isset($payload['payment_method']) && strtolower($payload['payment_method']) === 'card') {
            $payload['payment_method'] = 'credit_card';
        }
        if (!empty($payload['passengers']) && is_array($payload['passengers'])) {
            foreach ($payload['passengers'] as $idx => $p) {
                if (!empty($p['gender']) && is_string($p['gender'])) {
                    $payload['passengers'][$idx]['gender'] = ucfirst(strtolower(trim($p['gender'])));
                }
            }
        }

        $validator = Validator::make($payload, [
            'tour_id' => 'required|exists:tours,id',
            'batch_id' => 'nullable|integer',
            'selected_option_name' => 'nullable|string|max:120',
            'travel_date' => 'required|date',
            'adults_count' => 'required|integer|min:1',
            'children_count' => 'nullable|integer|min:0',
            'infants_count' => 'nullable|integer|min:0',
            'payment_method' => 'nullable|string|in:credit_card,easypaisa,jazzcash,bank_transfer,cash',
            'special_requests' => 'nullable|string|max:1000',
            'passengers' => 'required|array|min:1',
            'passengers.*.full_name' => 'required|string|max:255',
            'passengers.*.cnic_passport' => 'nullable|string|max:50',
            'passengers.*.gender' => 'nullable|string|in:Male,Female,Other',
            'passengers.*.age' => 'nullable|integer|min:0|max:120',
            'passengers.*.is_lead' => 'nullable|boolean',
            'passengers.*.phone' => 'nullable|string|max:30',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $tour = Tour::withoutGlobalScopes()->with('agency')->findOrFail($payload['tour_id']);

        if ($tour->status !== 'active') {
            $reason = match ($tour->status) {
                'coming_soon' => 'This tour package is coming soon and bookings are not open yet.',
                'sold_out' => 'This tour package is currently sold out.',
                'discontinued' => 'This tour package has been discontinued and is no longer available for booking.',
                default => 'This tour package is currently unavailable for booking.',
            };
            return response()->json([
                'success' => false,
                'message' => $reason,
            ], 422);
        }
        $adultsCount = (int) ($payload['adults_count'] ?? 1);
        $childrenCount = (int) ($payload['children_count'] ?? 0);
        $infantsCount = (int) ($payload['infants_count'] ?? 0);
        $totalTravelers = $adultsCount + $childrenCount + $infantsCount;
        $totalSeatsRequested = $adultsCount + $childrenCount;

        $tourMaxGroup = (int) ($tour->group_size_max ?: 20);
        if ($totalTravelers > $tourMaxGroup) {
            return response()->json([
                'success' => false,
                'message' => "Maximum {$tourMaxGroup} travelers allowed for '{$tour->title}' (requested {$totalTravelers}).",
                'errors' => [
                    'adults_count' => ["Total travelers cannot exceed this tour's maximum capacity of {$tourMaxGroup}."],
                ],
            ], 422);
        }

        try {
            $booking = DB::transaction(function () use (
                $user, $tour, $payload, $adultsCount, $childrenCount, $totalSeatsRequested, $totalTravelers
            ) {
                $batch = null;
                if (!empty($payload['batch_id'])) {
                    $batch = TourBatch::where('id', $payload['batch_id'])
                        ->where('tour_id', $tour->id)
                        ->lockForUpdate()
                        ->first();

                    if ($batch && $batch->available_seats < $totalTravelers) {
                        throw ValidationException::withMessages([
                            'batch_id' => ['Only ' . $batch->available_seats . ' seat(s) available for the selected departure batch.'],
                        ]);
                    }
                }

                // Resolve selected Package Option (Hotel Tier) server-side so price cannot be tampered
                $selectedOptionData = null;
                $optionPrice = null;
                if (!empty($payload['selected_option_name']) && is_array($tour->package_options)) {
                    foreach ($tour->package_options as $opt) {
                        if (strcasecmp(trim((string) ($opt['name'] ?? '')), trim((string) $payload['selected_option_name'])) === 0) {
                            $selectedOptionData = $opt;
                            $optionPrice = isset($opt['price_per_pax']) ? (float) $opt['price_per_pax'] : null;
                            break;
                        }
                    }
                }

                $unitPrice = $optionPrice !== null
                    ? $optionPrice
                    : (($batch && $batch->price_override)
                        ? $batch->price_override
                        : ($tour->discount_price ?: $tour->base_price));
                $subtotal = ($adultsCount * $unitPrice) + ($childrenCount * ($unitPrice * 0.75));

                $discountAmount = 0;
                $taxAmount = 0;
                $totalAmount = max(0, ($subtotal - $discountAmount) + $taxAmount);

                $booking = Booking::create([
                    'booking_number' => 'YTE-' . strtoupper(Str::random(6)),
                    'user_id' => $user->id,
                    'agency_id' => $tour->agency_id,
                    'tour_id' => $tour->id,
                    'batch_id' => $batch?->id,
                    'selected_option' => $selectedOptionData,
                    'travel_date' => $payload['travel_date'],
                    'adults_count' => $adultsCount,
                    'children_count' => $childrenCount,
                    'subtotal' => $subtotal,
                    'discount_amount' => $discountAmount,
                    'tax_amount' => $taxAmount,
                    'total_amount' => $totalAmount,
                    'coupon_code' => null,
                    'status' => 'confirmed',
                    'payment_status' => 'paid',
                    'payment_method' => $payload['payment_method'] ?? 'credit_card',
                    'special_requests' => $payload['special_requests'] ?? null,
                    'qr_code_token' => 'YTE_PASS_' . strtoupper(Str::random(12)),
                ]);

                foreach ($payload['passengers'] as $index => $p) {
                    BookingPassenger::create([
                        'booking_id' => $booking->id,
                        'full_name' => $p['full_name'],
                        'cnic_passport' => $p['cnic_passport'] ?? null,
                        'gender' => $p['gender'] ?? 'Male',
                        'age' => $p['age'] ?? 25,
                        'is_lead' => $p['is_lead'] ?? ($index === 0),
                        'phone' => $p['phone'] ?? ($user->phone ?: '+92 300 0000000'),
                    ]);
                }

                if ($batch) {
                    $batch->decrement('available_seats', $totalSeatsRequested);
                    $batch->refresh();
                    if ($batch->available_seats <= 0) {
                        $batch->update(['status' => 'sold_out']);
                    } elseif ($batch->available_seats <= 4) {
                        $batch->update(['status' => 'almost_full']);
                    }
                }

                return $booking;
            });

            $loadedBooking = Booking::withoutGlobalScopes()
                ->with(['tour.destination', 'tour.agency', 'passengers', 'batch', 'user:id,name,email,phone'])
                ->findOrFail($booking->id);

            return response()->json([
                'success' => true,
                'message' => 'Booking successfully confirmed! Your Digital Boarding Pass is ready.',
                'data' => [
                    'booking' => $loadedBooking,
                ],
                'booking' => $loadedBooking,
            ], 201);
        } catch (ValidationException $ve) {
            return response()->json([
                'success' => false,
                'message' => collect($ve->errors())->flatten()->first(),
                'errors' => $ve->errors(),
            ], 422);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Failed to complete booking.',
            ], 500);
        }
    }

    /**
     * Get bookings of currently authenticated traveler.
     */
    public function myBookings(Request $request): JsonResponse
    {
        $user = $request->user();

        $bookings = Booking::withoutGlobalScopes()
            ->with(['tour.destination', 'tour.agency', 'agency:id,name,email,phone', 'passengers', 'batch'])
            ->where('user_id', $user->id)
            ->latest()
            ->get();

        return response()->json([
            'success' => true,
            'count' => $bookings->count(),
            'data' => $bookings,
        ]);
    }

    /**
     * Get single booking details with QR pass.
     */
    public function show(Request $request, string $idOrNumber): JsonResponse
    {
        $user = $request->user();

        $query = Booking::withoutGlobalScopes()
            ->with(['tour.destination', 'tour.agency', 'agency:id,name,email,phone', 'passengers', 'batch', 'user:id,name,email,phone']);

        if (is_numeric($idOrNumber)) {
            $booking = $query->find($idOrNumber);
        } else {
            $booking = $query->where('booking_number', $idOrNumber)->orWhere('qr_code_token', $idOrNumber)->first();
        }

        if (!$booking) {
            return response()->json([
                'success' => false,
                'message' => 'Booking not found.',
            ], 404);
        }

        if (
            $booking->user_id !== $user->id &&
            (!$user->agency_id || $booking->agency_id !== $user->agency_id) &&
            !$user->isSuperAdmin()
        ) {
            return response()->json([
                'success' => false,
                'message' => 'Unauthorized access to this booking.',
            ], 403);
        }

        return response()->json([
            'success' => true,
            'data' => $booking,
        ]);
    }

    /**
     * Cancel a booking.
     */
    public function cancel(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::withoutGlobalScopes()->with('batch')->findOrFail($id);

        $canAgencyCancel = $user->isAgencyOwner() && $user->agency_id && $booking->agency_id === $user->agency_id;

        if ($booking->user_id !== $user->id && !$canAgencyCancel && !$user->isSuperAdmin()) {
            return response()->json(['success' => false, 'message' => 'Unauthorized action'], 403);
        }

        if ($booking->status === 'cancelled') {
            return response()->json(['success' => false, 'message' => 'Booking is already cancelled.'], 400);
        }

        DB::transaction(function () use ($booking) {
            $booking->status = 'cancelled';
            $booking->payment_status = 'refunded';
            $booking->save();

            if ($booking->batch_id) {
                $batch = TourBatch::where('id', $booking->batch_id)->lockForUpdate()->first();
                if ($batch) {
                    $seatsToRestore = $booking->adults_count + $booking->children_count;
                    $batch->increment('available_seats', $seatsToRestore);
                    $batch->refresh();
                    if ($batch->available_seats > 4) {
                        $batch->update(['status' => 'open']);
                    }
                }
            }
        });

        return response()->json([
            'success' => true,
            'message' => 'Booking #' . $booking->booking_number . ' has been cancelled.',
            'data' => $booking->fresh(['tour', 'passengers', 'batch']),
        ]);
    }
}
