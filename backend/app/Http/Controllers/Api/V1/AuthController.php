<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    /**
     * Public registration is disabled — only Super Admin and Super-Admin-onboarded Agency Owners exist.
     */
    public function register(Request $request): JsonResponse
    {
        return response()->json([
            'success' => false,
            'code' => 'REGISTRATION_DISABLED',
            'message' => 'Public registration is disabled. Agency Owner accounts are created exclusively by the Platform Super Admin.',
        ], 403);
    }

    /**
     * User Login.
     */
    public function login(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'email' => 'required|string|email',
            'password' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation error',
                'errors' => $validator->errors(),
            ], 422);
        }

        $user = User::with(['agency'])
            ->where('email', strtolower(trim($request->input('email'))))
            ->first();

        if (!$user || !Hash::check($request->input('password'), $user->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid email or password',
            ], 401);
        }

        if (!$user->is_active) {
            return response()->json([
                'success' => false,
                'message' => 'Your account is deactivated. Please contact support.',
            ], 403);
        }

        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Login successful',
            'token' => $token,
            'user' => $user,
            'data' => [
                'token' => $token,
                'token_type' => 'Bearer',
                'user' => $user,
            ],
        ]);
    }

    /**
     * Google OAuth Sign In (Requires a cryptographically verified Google ID Token).
     */
    public function google(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'id_token' => 'required|string',
        ], [
            'id_token.required' => 'A valid Google ID token is required for Google Sign-In.',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        try {
            $googleRes = Http::timeout(8)->get('https://oauth2.googleapis.com/tokeninfo', [
                'id_token' => $request->input('id_token'),
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Unable to verify Google token at this time.',
            ], 502);
        }

        if (!$googleRes->successful()) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid or expired Google ID token.',
            ], 401);
        }

        $payload = $googleRes->json();
        $emailVerified = filter_var($payload['email_verified'] ?? false, FILTER_VALIDATE_BOOLEAN);
        $email = isset($payload['email']) ? strtolower(trim($payload['email'])) : null;
        $googleSub = $payload['sub'] ?? null;

        $expectedClientId = config('services.google.client_id');
        if ($expectedClientId && ($payload['aud'] ?? null) !== $expectedClientId) {
            return response()->json([
                'success' => false,
                'message' => 'Google token audience mismatch.',
            ], 401);
        }

        if (!$email || !$emailVerified || !$googleSub) {
            return response()->json([
                'success' => false,
                'message' => 'Google account email is not verified.',
            ], 401);
        }

        $user = User::with(['agency'])->where('email', $email)->first();

        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'No Super Admin or Agency Owner account found for this Google email.',
            ], 403);
        } else {
            if (!$user->is_active) {
                return response()->json([
                    'success' => false,
                    'message' => 'Your account is deactivated. Please contact support.',
                ], 403);
            }

            if (!$user->google_id) {
                $user->update(['google_id' => $googleSub]);
            } elseif ($user->google_id !== $googleSub) {
                return response()->json([
                    'success' => false,
                    'message' => 'Google account mismatch.',
                ], 401);
            }
        }

        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'success' => true,
            'message' => 'Google authentication successful',
            'token' => $token,
            'user' => $user,
            'data' => [
                'token' => $token,
                'token_type' => 'Bearer',
                'user' => $user,
            ],
        ]);
    }

    /**
     * Forgot Password Request (Stores hashed OTP with 15-minute expiry).
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'email' => 'required|string|email|exists:users,email',
        ], [
            'email.exists' => 'No account found with this email address.',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $email = strtolower(trim($request->input('email')));
        $otp = (string) random_int(100000, 999999);

        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $email],
            [
                'token' => Hash::make($otp),
                'created_at' => Carbon::now(),
            ]
        );

        $response = [
            'success' => true,
            'message' => 'Password reset verification code has been generated for ' . $email,
        ];

        // Expose OTP only in local/testing environments, NEVER in production
        if (app()->environment(['local', 'testing'])) {
            $response['dev_reset_code'] = $otp;
        }

        return response()->json($response);
    }

    /**
     * Reset Password (Verifies 6-digit OTP & 15-minute expiration).
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'email' => 'required|string|email|exists:users,email',
            'code' => 'required|string|min:4|max:64',
            'password' => 'required|string|min:6|confirmed',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => $validator->errors()->first(),
                'errors' => $validator->errors(),
            ], 422);
        }

        $email = strtolower(trim($request->input('email')));
        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (!$record) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid or expired verification code.',
            ], 422);
        }

        if (Carbon::parse($record->created_at)->addMinutes(15)->isPast()) {
            DB::table('password_reset_tokens')->where('email', $email)->delete();
            return response()->json([
                'success' => false,
                'message' => 'Verification code has expired. Please request a new code.',
            ], 422);
        }

        if (!Hash::check($request->input('code'), $record->token)) {
            return response()->json([
                'success' => false,
                'message' => 'Invalid verification code.',
            ], 422);
        }

        $user = User::where('email', $email)->firstOrFail();
        $user->password = Hash::make($request->input('password'));
        $user->save();

        // Revoke old tokens and consume reset OTP
        $user->tokens()->delete();
        DB::table('password_reset_tokens')->where('email', $email)->delete();

        return response()->json([
            'success' => true,
            'message' => 'Password has been reset successfully. You can now log in.',
        ]);
    }

    /**
     * Get Authenticated User.
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user()->load(['agency']);

        return response()->json([
            'success' => true,
            'user' => $user,
            'data' => $user,
        ]);
    }

    /**
     * Update Authenticated User Profile, Avatar & Agency Info.
     */
    public function updateProfile(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'name' => 'required|string|max:160',
            'phone' => 'nullable|string|max:40',
            'designation' => 'nullable|string|max:120',
            'avatar' => 'nullable|string|max:500',
            'remove_avatar' => 'nullable|boolean',
            'avatar_file' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
            'agency_name' => 'nullable|string|max:160',
            'agency_city' => 'nullable|string|max:100',
            'agency_phone' => 'nullable|string|max:40',
            'agency_address' => 'nullable|string|max:255',
        ]);

        $user->name = trim($validated['name']);
        if (array_key_exists('phone', $validated)) {
            $user->phone = trim((string) $validated['phone']) ?: null;
        }
        if (array_key_exists('designation', $validated)) {
            $user->designation = trim((string) $validated['designation']) ?: null;
        }

        if ($request->boolean('remove_avatar')) {
            $user->avatar = null;
        } elseif ($request->hasFile('avatar_file')) {
            $file = $request->file('avatar_file');
            $ext = strtolower($file->getClientOriginalExtension() ?: 'jpg');
            $filename = 'avatar_' . $user->id . '_' . date('Ymd_His') . '_' . Str::random(6) . '.' . $ext;
            $targetDir = public_path('uploads/avatars');
            if (!is_dir($targetDir)) {
                @mkdir($targetDir, 0755, true);
            }
            $file->move($targetDir, $filename);
            $user->avatar = url('uploads/avatars/' . $filename);
        } elseif (!empty($validated['avatar'])) {
            $user->avatar = trim($validated['avatar']);
        }

        $user->profile_completed = true;
        $user->save();

        // Update linked agency details when Agency Owner saves workspace info
        if ($user->role === 'agency_owner' && $user->agency) {
            $agency = $user->agency;
            if (!empty($validated['agency_name'])) {
                $agency->name = trim($validated['agency_name']);
            }
            if (array_key_exists('agency_city', $validated)) {
                $agency->city = trim((string) $validated['agency_city']) ?: $agency->city;
            }
            if (array_key_exists('agency_phone', $validated)) {
                $agency->phone = trim((string) $validated['agency_phone']) ?: $agency->phone;
            }
            if (array_key_exists('agency_address', $validated)) {
                $agency->address = trim((string) $validated['agency_address']) ?: null;
            }
            $agency->save();
        }

        $freshUser = $user->fresh(['agency']);

        return response()->json([
            'success' => true,
            'message' => 'Profile updated successfully.',
            'user' => $freshUser,
            'data' => $freshUser,
        ]);
    }

    /**
     * Change Authenticated User Password.
     */
    public function changePassword(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'current_password' => 'required|string',
            'new_password' => 'required|string|min:6|confirmed',
        ]);

        if (!Hash::check($validated['current_password'], $user->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Current password is incorrect.',
            ], 422);
        }

        $user->password = Hash::make($validated['new_password']);
        $user->save();

        return response()->json([
            'success' => true,
            'message' => 'Password updated successfully.',
        ]);
    }

    /**
     * Logout.
     */
    public function logout(Request $request): JsonResponse
    {
        if ($request->user() && $request->user()->currentAccessToken()) {
            $request->user()->currentAccessToken()->delete();
        }

        return response()->json([
            'success' => true,
            'message' => 'Logged out successfully',
        ]);
    }
}
