<?php

declare(strict_types=1);

/** Built-in, self-contained examples; no external credentials or assets required. */
function previewStarterFiles(string $starter): array
{
    $examples = [
        'blank' => [
            '<div class="layout"><div class="value">{{ $data["title"] ?? "Hello from LaraPaper" }}</div></div>',
            ['title' => 'Hello from LaraPaper'],
        ],
        'calendar' => [
            <<<'BLADE'
            <div class="layout layout--col" style="padding:12px;align-items:stretch">
                <div class="title">Upcoming events</div>
                @foreach(array_slice($data['events'] ?? [],0,5) as $event)
                    <div class="item" style="display:flex;gap:12px;border-bottom:1px solid #999;padding:8px 0">
                        <strong>{{ $event['time'] }}</strong><span>{{ $event['title'] }}</span>
                    </div>
                @endforeach
            </div>
            BLADE,
            ['events' => [['time'=>'09:00','title'=>'School run'],['time'=>'12:30','title'=>'Lunch'],['time'=>'17:00','title'=>'Family time']]],
        ],
        'weather' => [
            <<<'BLADE'
            <div class="layout layout--col">
                <div class="title">{{ $data['location'] ?? 'Weather' }}</div>
                <div class="value">{{ $data['temperature'] ?? '--' }}°C</div>
                <div class="label">{{ $data['condition'] ?? '' }}</div>
                <div>High {{ $data['high'] ?? '--' }}° · Low {{ $data['low'] ?? '--' }}°</div>
            </div>
            BLADE,
            ['location'=>'Local weather','temperature'=>12,'condition'=>'Cloudy','high'=>15,'low'=>7],
        ],
        'photo' => [
            <<<'BLADE'
            <div style="position:absolute;inset:0;background:#ddd;display:grid;place-items:center;overflow:hidden">
                @if(!empty($data['photo_url']))
                    <img src="{{ $data['photo_url'] }}" alt="" style="width:100%;height:100%;object-fit:cover">
                @else
                    <svg viewBox="0 0 320 180" style="width:100%;height:100%" preserveAspectRatio="xMidYMid slice">
                        <rect width="320" height="180" fill="#ddd"/><circle cx="240" cy="45" r="22" fill="#fff"/>
                        <path d="M0 155L95 40L175 155L235 85L320 155V180H0Z" fill="#555"/>
                    </svg>
                @endif
                <div style="position:absolute;bottom:8px;left:8px;background:white;padding:6px">{{ $data['caption'] ?? '' }}</div>
            </div>
            BLADE,
            ['photo_url'=>'','caption'=>'Your photo here'],
        ],
        'dashboard' => [
            <<<'BLADE'
            <div class="layout" style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;padding:8px">
                @foreach(array_slice($data['metrics'] ?? [],0,4) as $metric)
                    <div style="border:1px solid;padding:8px;display:grid;place-items:center">
                        <span class="label">{{ $metric['label'] }}</span>
                        <strong class="value">{{ $metric['value'] }}</strong>
                    </div>
                @endforeach
            </div>
            BLADE,
            ['metrics'=>[['label'=>'Temperature','value'=>'21°C'],['label'=>'Humidity','value'=>'52%'],['label'=>'Power','value'=>'240W'],['label'=>'Devices','value'=>'8']]],
        ],
        'chart' => [
            <<<'BLADE'
            <div class="layout layout--col" style="padding:12px;align-items:stretch">
                <div class="title">{{ $data['title'] ?? 'Weekly totals' }}</div>
                @foreach(array_slice($data['points'] ?? [],0,7) as $point)
                    <div style="display:flex;align-items:center;gap:8px">
                        <span style="width:45px">{{ $point['label'] }}</span>
                        <div style="height:16px;background:#333;width:{{ max(0,min(100,(float)$point['value'])) }}%"></div>
                        <span>{{ $point['value'] }}</span>
                    </div>
                @endforeach
            </div>
            BLADE,
            ['title'=>'Weekly totals','points'=>[['label'=>'Mon','value'=>35],['label'=>'Tue','value'=>65],['label'=>'Wed','value'=>50],['label'=>'Thu','value'=>80],['label'=>'Fri','value'=>40]]],
        ],
        'api' => [
            '<div class="layout layout--col"><div class="title">API response</div><div class="value">{{ $data["message"] ?? "Waiting for data" }}</div></div>',
            ['message'=>'Sample API response'],
        ],
    ];
    if (!isset($examples[$starter])) {
        throw new InvalidArgumentException('Unknown starter template.');
    }
    [$markup, $sample] = $examples[$starter];
    $settings = "strategy: static\n";
    $transform = "async function run(input) {\n    return input;\n}\n";
    if ($starter === 'api') {
        $settings = "strategy: static\nserverless_language: node\ncustom_fields:\n  - keyname: api_url\n    name: API URL\n    field_type: string\n    default: https://example.test/api\n";
        $transform = <<<'JS'
        async function run(input) {
            const url = input.trmnl?.plugin_settings?.custom_fields_values?.api_url;
            if (!url) return { message: 'Configure API URL' };
            const response = await fetch(url);
            if (!response.ok) throw new Error('HTTP ' + response.status);
            const data = await response.json();
            return { message: data.message ?? 'API connected' };
        }
        JS;
    }
    return [
        'full.blade.php' => $markup . "\n",
        'fixtures/sample.json' => json_encode($sample, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR) . "\n",
        'transform.js' => $transform . "\n",
        'settings.yml' => $settings,
    ];
}
