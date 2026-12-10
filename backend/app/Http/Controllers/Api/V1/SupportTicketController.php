<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\SupportTicket;
use App\Models\SupportTicketReply;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class SupportTicketController extends Controller
{
    /**
     * Super Admin: List all platform support tickets with stats & filters.
     */
    public function adminIndex(Request $request): JsonResponse
    {
        $query = SupportTicket::with([
            'user:id,name,email,role,avatar',
            'agency:id,name,city',
        ])->withCount('replies')->latest();

        if ($request->filled('status') && $request->input('status') !== 'all') {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('priority') && $request->input('priority') !== 'all') {
            $query->where('priority', $request->input('priority'));
        }
        if ($request->filled('search')) {
            $q = trim((string) $request->input('search'));
            $query->where(function ($sub) use ($q) {
                $sub->where('ticket_number', 'like', "%{$q}%")
                    ->orWhere('subject', 'like', "%{$q}%")
                    ->orWhere('message', 'like', "%{$q}%");
            });
        }

        $tickets = $query->get();

        $counts = SupportTicket::selectRaw("
            COUNT(*) as total,
            SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as open_count,
            SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_count,
            SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved_count,
            SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed_count,
            SUM(CASE WHEN priority = 'urgent' AND status IN ('open','in_progress') THEN 1 ELSE 0 END) as urgent_open_count
        ")->first();

        return response()->json([
            'success' => true,
            'stats' => [
                'total' => (int) ($counts->total ?? 0),
                'open' => (int) ($counts->open_count ?? 0),
                'in_progress' => (int) ($counts->in_progress_count ?? 0),
                'resolved' => (int) ($counts->resolved_count ?? 0),
                'closed' => (int) ($counts->closed_count ?? 0),
                'urgent_open' => (int) ($counts->urgent_open_count ?? 0),
            ],
            'data' => $tickets,
        ]);
    }

    /**
     * Super Admin: View single ticket with full conversation thread.
     */
    public function adminShow(int $id): JsonResponse
    {
        $ticket = SupportTicket::with([
            'user:id,name,email,role,phone,avatar',
            'agency:id,name,email,city',
            'replies.user:id,name,role,avatar',
        ])->findOrFail($id);

        return response()->json([
            'success' => true,
            'data' => $ticket,
        ]);
    }

    /**
     * Super Admin: Reply to a support ticket.
     */
    public function adminReply(Request $request, int $id): JsonResponse
    {
        $ticket = SupportTicket::findOrFail($id);

        $validated = $request->validate([
            'message' => 'required|string|max:5000',
            'status' => 'nullable|in:open,in_progress,resolved,closed',
        ]);

        $reply = SupportTicketReply::create([
            'ticket_id' => $ticket->id,
            'user_id' => $request->user()->id,
            'is_admin_reply' => true,
            'message' => trim($validated['message']),
        ]);

        $ticket->last_replied_at = Carbon::now();
        if (!empty($validated['status'])) {
            $ticket->status = $validated['status'];
            if ($validated['status'] === 'resolved') {
                $ticket->resolved_at = Carbon::now();
            }
        } elseif ($ticket->status === 'open') {
            $ticket->status = 'in_progress';
        }
        $ticket->save();

        $ticket->load([
            'user:id,name,email,role,phone,avatar',
            'agency:id,name,email,city',
            'replies.user:id,name,role,avatar',
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Reply sent successfully.',
            'reply' => $reply,
            'data' => $ticket,
        ], 201);
    }

    /**
     * Super Admin: Update ticket status.
     */
    public function adminUpdateStatus(Request $request, int $id): JsonResponse
    {
        $ticket = SupportTicket::findOrFail($id);
        $validated = $request->validate([
            'status' => 'required|in:open,in_progress,resolved,closed',
        ]);

        $ticket->status = $validated['status'];
        if ($validated['status'] === 'resolved' && !$ticket->resolved_at) {
            $ticket->resolved_at = Carbon::now();
        }
        $ticket->save();

        return response()->json([
            'success' => true,
            'message' => 'Ticket status updated.',
            'data' => $ticket,
        ]);
    }

    /**
     * Super Admin: Update ticket priority.
     */
    public function adminUpdatePriority(Request $request, int $id): JsonResponse
    {
        $ticket = SupportTicket::findOrFail($id);
        $validated = $request->validate([
            'priority' => 'required|in:low,medium,high,urgent',
        ]);

        $ticket->priority = $validated['priority'];
        $ticket->save();

        return response()->json([
            'success' => true,
            'message' => 'Ticket priority updated.',
            'data' => $ticket,
        ]);
    }

    /**
     * Super Admin: Delete a ticket permanently.
     */
    public function adminDestroy(int $id): JsonResponse
    {
        $ticket = SupportTicket::findOrFail($id);
        $ticket->delete();

        return response()->json([
            'success' => true,
            'message' => 'Support ticket deleted.',
        ]);
    }

    // ── AUTHENTICATED USER / AGENCY TICKET ENDPOINTS ─────────

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $tickets = SupportTicket::withCount('replies')
            ->where('user_id', $user->id)
            ->latest()
            ->get();

        return response()->json([
            'success' => true,
            'data' => $tickets,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validate([
            'subject' => 'required|string|max:200',
            'category' => 'nullable|string|max:60',
            'priority' => 'nullable|in:low,medium,high,urgent',
            'message' => 'required|string|max:5000',
        ]);

        $ticket = SupportTicket::create([
            'ticket_number' => 'TKT-' . date('ymd') . '-' . strtoupper(Str::random(4)),
            'user_id' => $user->id,
            'agency_id' => $user->agency_id,
            'subject' => trim($validated['subject']),
            'category' => trim((string) ($validated['category'] ?? 'general')) ?: 'general',
            'priority' => $validated['priority'] ?? 'medium',
            'status' => 'open',
            'message' => trim($validated['message']),
        ]);

        $ticket->load(['user:id,name,email,role,avatar', 'agency:id,name,city']);

        return response()->json([
            'success' => true,
            'message' => "Support ticket {$ticket->ticket_number} created successfully.",
            'data' => $ticket,
        ], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $ticket = SupportTicket::with(['replies.user:id,name,role,avatar'])
            ->where('id', $id)
            ->when($user->role !== 'super_admin', fn ($q) => $q->where('user_id', $user->id))
            ->firstOrFail();

        return response()->json([
            'success' => true,
            'data' => $ticket,
        ]);
    }

    public function reply(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $ticket = SupportTicket::where('id', $id)
            ->when($user->role !== 'super_admin', fn ($q) => $q->where('user_id', $user->id))
            ->firstOrFail();

        $validated = $request->validate([
            'message' => 'required|string|max:5000',
        ]);

        $reply = SupportTicketReply::create([
            'ticket_id' => $ticket->id,
            'user_id' => $user->id,
            'is_admin_reply' => $user->role === 'super_admin',
            'message' => trim($validated['message']),
        ]);

        $ticket->last_replied_at = Carbon::now();
        if ($ticket->status === 'resolved' || $ticket->status === 'closed') {
            $ticket->status = 'open';
        }
        $ticket->save();

        return response()->json([
            'success' => true,
            'message' => 'Reply added.',
            'data' => $reply,
        ], 201);
    }

    public function close(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $ticket = SupportTicket::where('id', $id)
            ->when($user->role !== 'super_admin', fn ($q) => $q->where('user_id', $user->id))
            ->firstOrFail();

        $ticket->status = 'closed';
        $ticket->save();

        return response()->json([
            'success' => true,
            'message' => 'Ticket closed.',
            'data' => $ticket,
        ]);
    }
}
