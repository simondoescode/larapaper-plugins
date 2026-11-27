@php
    $layout = $size ?? 'full';
    $sensors = $data['sensors'] ?? [];
    [$columns, $capacity] = match ($layout) {
        'half_vertical' => [2, 12],
        'half_horizontal' => [4, 12],
        'quadrant' => [2, 8],
        default => count($sensors) <= 4 ? [2, 20] : [4, 20],
    };
    $remaining = count($sensors) - $capacity;
@endphp

<style>
    .ha-readings { box-sizing: border-box; padding: 16px 20px; font: 16px/1.2 system-ui, sans-serif; }
    .ha-readings h1 { margin: 0 0 12px; font-size: 28px; }
    .ha-readings dl {
        display: grid;
        grid-template-columns: repeat(var(--ha-columns), minmax(0, 1fr));
        gap: 8px 14px;
        margin: 0;
    }
    .ha-readings dl > div { padding-top: 5px; border-top: 1px solid; }
    .ha-readings dt, .ha-readings dd { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ha-readings dd { margin: 1px 0 0; font-size: 24px; font-weight: 700; }
    .ha-readings__more { margin: 7px 0 0; }
    .ha-readings--spacious { padding: 24px 32px; font-size: 21px; }
    .ha-readings--spacious h1 { margin-bottom: 18px; font-size: 36px; }
    .ha-readings--spacious dl { gap: 12px 28px; }
    .ha-readings--spacious dl > div { padding-top: 10px; border-width: 2px; }
    .ha-readings--spacious dd { font-size: 38px; }
    .ha-readings--half_vertical { padding: 14px 16px; }
    .ha-readings--half_vertical dd { font-size: 22px; }
    .ha-readings--half_horizontal, .ha-readings--quadrant { padding: 8px 12px; font-size: 13px; }
    .ha-readings--half_horizontal h1, .ha-readings--quadrant h1 { margin-bottom: 5px; font-size: 19px; }
    .ha-readings--half_horizontal dl, .ha-readings--quadrant dl { gap: 4px 10px; }
    .ha-readings--half_horizontal dl > div, .ha-readings--quadrant dl > div { padding-top: 2px; }
    .ha-readings--half_horizontal dd, .ha-readings--quadrant dd { font-size: 16px; }
    .ha-readings--half_horizontal .ha-readings__more, .ha-readings--quadrant .ha-readings__more { margin-top: 5px; }
    .ha-readings--quadrant { font-size: 12px; }
    .ha-readings--quadrant dd { font-size: 15px; }
</style>

<main class="ha-readings ha-readings--{{ $layout }}{{ $layout === 'full' && $columns === 2 ? ' ha-readings--spacious' : '' }}"
      style="--ha-columns: {{ $columns }}">
    <h1>Home readings</h1>
    @if ($sensors)
        <dl>
            @foreach (array_slice($sensors, 0, $capacity) as $sensor)
                <div>
                    <dt>{{ $sensor['label'] }}</dt>
                    <dd>{{ $sensor['value'] ?? 'Unavailable' }}</dd>
                </div>
            @endforeach
        </dl>
        @if ($remaining > 0)
            <p class="ha-readings__more">+{{ $remaining }} more</p>
        @endif
    @else
        <p>No sensor readings available.</p>
    @endif
</main>
