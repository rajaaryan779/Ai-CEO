<?php
// Goes in app/Http/Controllers. Uses php/AiCeo.php, which goes in app/Services.
namespace App\Http\Controllers;

use AiCeoReceiver;
use AiCeoStore;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\View\View;

require_once app_path('Services/AiCeo.php');

class AiCeoController extends Controller
{
    public function receive(Request $request): JsonResponse
    {
        $receiver = new AiCeoReceiver((string) config('services.ai_ceo.secret'), $this->store());
        // getContent() is the exact text that was sent; the signature covers that.
        [$status, $answer] = $receiver->receive(
            $request->getContent(),
            (string) $request->header('X-AiCEO-Timestamp'),
            (string) $request->header('X-AiCEO-Signature'),
        );
        return response()->json($answer, $status)->header('Cache-Control', 'no-store');
    }

    public function show(string $slug): View
    {
        $post = $this->store()->published($slug) ?? abort(404);
        return view('ai-ceo-article', ['post' => $post, 'url' => $this->store()->url($post)]);
    }

    private function store(): AiCeoStore
    {
        return new AiCeoStore(DB::connection()->getPdo(), rtrim((string) config('app.url'), '/') . '/blog/');
    }
}
