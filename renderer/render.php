<?php

declare(strict_types=1);

function renderOgPreview(string $html, int $width, int $height): string
{
    $node = getenv('NODE_BIN') ?: 'node';
    $errors = @tmpfile();
    if ($errors === false) {
        throw new RuntimeException('Could not open the renderer log.');
    }

    try {
        $process = @proc_open(
            [$node, __DIR__ . '/capture.cjs', (string) $width, (string) $height],
            [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => $errors],
            $pipes,
        );
        if (!is_resource($process)) {
            error_log('2-bit renderer startup: ' . (error_get_last()['message'] ?? 'Node.js failed to start.'));
            throw new RuntimeException('Could not start Node.js for the 2-bit renderer.');
        }

        $inputSent = @fwrite($pipes[0], $html) === strlen($html);
        fclose($pipes[0]);
        $png = stream_get_contents($pipes[1]);
        fclose($pipes[1]);
        $exitCode = proc_close($process);

        if (!$inputSent || $exitCode !== 0 || $png === false || !str_starts_with($png, "\x89PNG\r\n\x1a\n")) {
            rewind($errors);
            error_log('2-bit preview: ' . trim(stream_get_contents($errors)));
            throw new RuntimeException('The 2-bit renderer could not produce an image.');
        }

        return $png;
    } finally {
        fclose($errors);
    }
}
