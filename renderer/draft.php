<?php

declare(strict_types=1);

function draftError(string $message, int $status): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['error' => $message], JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

/** Accept draft Blade only from the browser page served on the local preview origin. */
function readPreviewDraft(): array
{
    header('Cache-Control: no-store');
    $host = strtolower($_SERVER['HTTP_HOST'] ?? '');
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? 'same-origin';
    if (!preg_match('/^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/D', $host)
        || !in_array($origin, ['http://' . $host, 'https://' . $host], true)
        || $site !== 'same-origin') {
        draftError('Open the preview on localhost to make live edits.', 403);
    }

    if (($_SERVER['CONTENT_TYPE'] ?? '') !== 'application/json') {
        draftError('Drafts must be sent as JSON.', 415);
    }
    $limit = 1024 * 1024;
    $body = file_get_contents('php://input', false, null, 0, $limit + 1);
    if ($body === false || strlen($body) > $limit) {
        draftError('The draft is too large to preview.', 413);
    }

    try {
        $draft = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        draftError('The preview request contains invalid JSON.', 400);
    }
    if (!is_array($draft) || $draft === []
        || array_diff(array_keys($draft), ['blade', 'data'])
        || array_filter($draft, fn (mixed $value) => !is_string($value))) {
        draftError('Send a Blade template or sample JSON draft as text.', 400);
    }

    return $draft;
}
