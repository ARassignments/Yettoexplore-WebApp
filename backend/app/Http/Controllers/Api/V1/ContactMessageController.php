<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ContactMessage;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ContactMessageController extends Controller
{
    /**
     * Public: Submit a Contact Us / Tour Enquiry message.
     * Hardened with strict validation, SQLi/XSS filtering, honeypot trap, and flood deduplication.
     */
    public function store(Request $request): JsonResponse
    {
        // 1. Bot Honeypot Trap (hidden field must remain empty)
        if ($request->filled('website')) {
            return response()->json([
                'success' => false,
                'code' => 'SPAM_DETECTED',
                'message' => 'Invalid form submission detected.',
            ], 422);
        }

        // 2. Strict Schema & Character Whitelist Validation
        $validated = $request->validate([
            'title' => ['required', 'string', 'in:Mr,Mrs,Ms,Miss,Dr,Prof'],
            'first_name' => ['required', 'string', 'min:2', 'max:80', 'regex:/^[\pL\s\-\'\.]+$/u'],
            'last_name' => ['required', 'string', 'min:2', 'max:80', 'regex:/^[\pL\s\-\'\.]+$/u'],
            'email' => ['required', 'email:rfc', 'max:160'],
            'phone' => ['nullable', 'string', 'min:7', 'max:25', 'regex:/^[\+\d\s\-\(\)]+$/'],
            'country' => ['required', 'string', 'min:2', 'max:100', 'regex:/^[\pL\s\-\'\(\)\.]+$/u'],
            'subject' => ['nullable', 'string', 'max:180'],
            'message' => ['required', 'string', 'min:10', 'max:2000'],
            'newsletter_opt_in' => ['nullable', 'boolean'],
        ], [
            'title.in' => 'Please select a valid title.',
            'first_name.regex' => 'First name may only contain letters, spaces, hyphens, or apostrophes.',
            'last_name.regex' => 'Last name may only contain letters, spaces, hyphens, or apostrophes.',
            'phone.regex' => 'Please enter a valid phone number (digits, +, spaces, or hyphens only).',
            'country.regex' => 'Please select a valid country.',
        ]);

        // 3. Sanitize strings (strip HTML/PHP tags & control bytes)
        $clean = [
            'title' => $validated['title'],
            'first_name' => $this->sanitizeText($validated['first_name']),
            'last_name' => $this->sanitizeText($validated['last_name']),
            'email' => strtolower(trim($validated['email'])),
            'phone' => isset($validated['phone']) ? $this->sanitizeText($validated['phone']) : null,
            'country' => $this->sanitizeText($validated['country']),
            'subject' => isset($validated['subject']) && trim($validated['subject']) !== ''
                ? $this->sanitizeText($validated['subject'])
                : 'General Travel Enquiry',
            'message' => $this->sanitizeText($validated['message']),
        ];

        // 4. Explicit SQL Injection & XSS Payload Guard (defense-in-depth on top of PDO bindings)
        foreach (['first_name', 'last_name', 'country', 'subject', 'message'] as $field) {
            if ($this->containsMaliciousPayload((string) $request->input($field, ''))) {
                return response()->json([
                    'success' => false,
                    'code' => 'INVALID_INPUT',
                    'message' => 'Suspicious characters or unsafe code patterns are not allowed.',
                    'errors' => [
                        $field => ['Input contains disallowed characters or unsafe patterns.'],
                    ],
                ], 422);
            }
        }

        // 5. Anti-Flood Duplicate Submission Guard (same email + identical message within 5 minutes)
        $recentDuplicate = ContactMessage::where('email', $clean['email'])
            ->where('message', $clean['message'])
            ->where('created_at', '>=', Carbon::now()->subMinutes(5))
            ->exists();

        if ($recentDuplicate) {
            return response()->json([
                'success' => false,
                'code' => 'DUPLICATE_SUBMISSION',
                'message' => 'We have already received this exact enquiry. Please wait a few minutes before submitting again.',
            ], 429);
        }

        // 6. Store safely via Eloquent parameterized query
        $contact = ContactMessage::create([
            'title' => $clean['title'],
            'first_name' => $clean['first_name'],
            'last_name' => $clean['last_name'],
            'email' => $clean['email'],
            'phone' => $clean['phone'],
            'country' => $clean['country'],
            'subject' => $clean['subject'],
            'message' => $clean['message'],
            'newsletter_opt_in' => (bool) ($validated['newsletter_opt_in'] ?? false),
            'status' => 'new',
            'ip_address' => $request->ip(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Thank you for contacting YettoExplore! Our travel specialists will reply within 24 hours.',
            'data' => [
                'id' => $contact->id,
                'reference' => 'ENQ-' . str_pad((string) $contact->id, 5, '0', STR_PAD_LEFT),
                'created_at' => $contact->created_at,
            ],
        ], 201);
    }

    /**
     * Dashboard (Super Admin / Agency Owner): List contact messages with filters.
     */
    public function index(Request $request): JsonResponse
    {
        $query = ContactMessage::orderByDesc('created_at');

        if ($status = $request->query('status')) {
            if (in_array($status, ['new', 'read', 'replied', 'archived'], true)) {
                $query->where('status', $status);
            }
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search);
            $query->where(function ($q) use ($escaped) {
                $q->where('first_name', 'like', "%{$escaped}%")
                  ->orWhere('last_name', 'like', "%{$escaped}%")
                  ->orWhere('email', 'like', "%{$escaped}%")
                  ->orWhere('country', 'like', "%{$escaped}%")
                  ->orWhere('subject', 'like', "%{$escaped}%")
                  ->orWhere('message', 'like', "%{$escaped}%");
            });
        }

        $messages = $query->get();
        $newCount = ContactMessage::where('status', 'new')->count();

        return response()->json([
            'success' => true,
            'data' => $messages,
            'meta' => [
                'total' => $messages->count(),
                'new_count' => $newCount,
            ],
        ]);
    }

    /**
     * Dashboard (Super Admin / Agency Owner): Update status & internal notes.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $contact = ContactMessage::find($id);
        if (!$contact) {
            return response()->json(['success' => false, 'message' => 'Message not found.'], 404);
        }

        $validated = $request->validate([
            'status' => 'sometimes|in:new,read,replied,archived',
            'admin_notes' => 'nullable|string|max:2000',
        ]);

        if (isset($validated['admin_notes'])) {
            $validated['admin_notes'] = $this->sanitizeText($validated['admin_notes']);
        }

        if (isset($validated['status']) && $validated['status'] === 'replied' && !$contact->replied_at) {
            $validated['replied_at'] = Carbon::now();
        }

        $contact->update($validated);

        return response()->json([
            'success' => true,
            'message' => 'Contact message updated.',
            'data' => $contact->fresh(),
        ]);
    }

    /**
     * Dashboard (Super Admin / Agency Owner): Delete a contact message.
     */
    public function destroy(int $id): JsonResponse
    {
        $contact = ContactMessage::find($id);
        if (!$contact) {
            return response()->json(['success' => false, 'message' => 'Message not found.'], 404);
        }

        $contact->delete();

        return response()->json([
            'success' => true,
            'message' => 'Contact message deleted successfully.',
        ]);
    }

    private function sanitizeText(string $value): string
    {
        $clean = strip_tags($value);
        $clean = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $clean) ?? $clean;
        return trim($clean);
    }

    private function containsMaliciousPayload(string $value): bool
    {
        if ($value === '') return false;

        $patterns = [
            '/<\s*script\b/i',
            '/javascript\s*:/i',
            '/on(?:error|load|click|mouseover|focus)\s*=/i',
            '/\bunion\s+(?:all\s+)?select\b/i',
            '/\b(?:drop|truncate|alter)\s+(?:table|database)\b/i',
            '/\b(?:insert\s+into|delete\s+from|update\s+\w+\s+set)\b/i',
            '/(?:\'|")\s*(?:or|and)\s+(?:\'?\d+\'?\s*=\s*\'?\d+\'?|true)/i',
            '/;\s*(?:drop|delete|insert|update|select|exec|xp_)\b/i',
            '/\/\*.*?\*\//s',
            '/\bsleep\s*\(\s*\d+\s*\)/i',
            '/\bbenchmark\s*\(/i',
        ];

        foreach ($patterns as $pattern) {
            if (preg_match($pattern, $value)) {
                return true;
            }
        }

        return false;
    }
}
