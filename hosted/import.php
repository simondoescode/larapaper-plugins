<?php

declare(strict_types=1);

use Symfony\Component\Yaml\Yaml;

require '/app/vendor/autoload.php';

try {
    $source = file_get_contents('/tmp/recipe-settings.yml');
    $settings = Yaml::parse($source) ?? [];
    if (!is_array($settings)) {
        throw new InvalidArgumentException('Recipe settings must be a YAML mapping or a list of custom fields.');
    }
    $data = $settings['static_data'] ?? new stdClass();
    if (is_string($data)) {
        $data = json_decode($data, false, 512, JSON_THROW_ON_ERROR);
    }
    echo json_encode([
        'name' => is_string($settings['name'] ?? null) ? $settings['name'] : null,
        'fixture' => is_array($data) || is_object($data) ? $data : new stdClass(),
    ], JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    http_response_code(422);
    echo json_encode(['error' => 'Could not read recipe settings. ' . $error->getMessage()], JSON_INVALID_UTF8_SUBSTITUTE);
}
