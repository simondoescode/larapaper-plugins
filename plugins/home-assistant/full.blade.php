@php
    $layout = $size ?? 'full';
    $sensors = $data['sensors'] ?? [];
    $total = count($sensors);
    $sparse = $layout === 'full' && $total <= 4;
    [$columns, $capacity] = match ($layout) {
        'half_vertical' => [2, 12],
        'half_horizontal' => [5, 12],
        'quadrant' => [2, 8],
        default => [$sparse ? 2 : 4, 20],
    };
    $remaining = $total - $capacity;
    $fullRowHeight = $total <= 17 ? 72 : 57;
@endphp

<style>
    .ha-readings {
        --ha-row: var(--ha-full-row);
        --ha-gap: 7px;
        --ha-label: 13px;
        --ha-value: 25px;
        --ha-tile-padding: 4px 9px;
        box-sizing: border-box;
        padding: 13px 16px;
        background: #fff;
        color: #000;
        font: 14px/1.1 system-ui, sans-serif;
    }
    .ha-readings h1 {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0 0 9px;
        font-size: 21px;
        font-weight: 750;
    }
    .ha-readings h1::before {
        width: .8em;
        height: .8em;
        flex: none;
        background: currentColor;
        clip-path: polygon(50% 0, 100% 46%, 90% 46%, 90% 100%, 62% 100%, 62% 67%, 38% 67%, 38% 100%, 10% 100%, 10% 46%, 0 46%);
        content: '';
    }
    .ha-readings h1::after {
        flex: 1;
        height: 1px;
        background: #aaa;
        content: '';
    }
    .ha-readings__grid {
        display: grid;
        grid-template-columns: repeat(var(--ha-columns), minmax(0, 1fr));
        grid-auto-rows: var(--ha-row);
        gap: var(--ha-gap);
        margin: 0;
    }
    .ha-readings__tile {
        display: flex;
        flex-direction: column;
        justify-content: center;
        min-width: 0;
        padding: var(--ha-tile-padding);
        border: 1px solid #aaa;
        border-radius: 5px;
    }
    .ha-readings__tile dt, .ha-readings__tile dd {
        overflow: clip;
        overflow-clip-margin: 5px;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .ha-readings__tile dt {
        color: #444;
        font-size: var(--ha-label);
        font-weight: 600;
    }
    .ha-readings__tile dd {
        margin: 2px 0 0;
        font-size: var(--ha-value);
        font-weight: 750;
        line-height: 1.2;
        letter-spacing: -.03em;
        font-variant-numeric: tabular-nums;
    }
    .ha-readings__unit {
        font-size: .56em;
        font-weight: 650;
        letter-spacing: normal;
    }
    .ha-readings__tile--featured {
        --ha-label: 15px;
        --ha-value: 53px;
        --ha-tile-padding: 8px 16px;
        grid-column: span 2;
        grid-row: span 2;
        border-color: #000;
        background: #000;
        color: #fff;
    }
    .ha-readings__tile--featured dt { color: #fff; }
    .ha-readings__tile--featured dd { margin-top: 4px; }
    .ha-readings dd.ha-readings__value--text {
        font-size: max(12px, calc(var(--ha-value) * .63));
        letter-spacing: normal;
    }
    .ha-readings__indicator {
        display: inline-block;
        width: .46em;
        height: .46em;
        margin-right: .36em;
        border: 1px solid currentColor;
        border-radius: 50%;
        vertical-align: .15em;
    }
    .ha-readings__indicator--on { background: currentColor; }
    .ha-readings__more { margin: 5px 0 0; text-align: right; }

    .ha-readings--sparse { --ha-row: 76px; --ha-label: 15px; --ha-value: 35px; }
    .ha-readings--sparse .ha-readings__tile--featured { --ha-value: 66px; }
    .ha-readings--half_vertical {
        --ha-row: 43px;
        --ha-gap: 5px;
        --ha-label: 12px;
        --ha-value: 21px;
        --ha-tile-padding: 1px 7px;
        padding: 10px 12px;
    }
    .ha-readings--half_vertical .ha-readings__tile--featured { --ha-value: 42px; }
    .ha-readings--half_vertical .ha-readings__tile dd { margin-top: 0; }

    .ha-readings--half_horizontal, .ha-readings--quadrant {
        --ha-gap: 4px;
        --ha-label: 11px;
        --ha-value: 16px;
        --ha-tile-padding: 1px 6px;
        padding: 6px 8px;
        font-size: 12px;
    }
    .ha-readings--half_horizontal h1, .ha-readings--quadrant h1 {
        margin-bottom: 5px;
        font-size: 16px;
    }
    .ha-readings--half_horizontal { --ha-row: 49px; --ha-label: 12px; --ha-value: 21px; }
    .ha-readings--half_horizontal .ha-readings__grid { grid-template-columns: 1.3fr repeat(4, minmax(0, 1fr)); }
    .ha-readings--half_horizontal .ha-readings__tile--featured {
        --ha-label: 13px;
        --ha-value: 38px;
        --ha-tile-padding: 4px 9px;
        grid-column: 1;
        grid-row: span 3;
    }

    .ha-readings--quadrant {
        --ha-row: 32px;
        --ha-gap: 2px;
        --ha-label: 10px;
        --ha-value: 15px;
        --ha-tile-padding: 0 6px;
        padding-block: 5px;
    }
    .ha-readings--quadrant h1 { margin-bottom: 3px; font-size: 15px; }
    .ha-readings--quadrant .ha-readings__grid { grid-template-rows: 42px; }
    .ha-readings--quadrant .ha-readings__tile--featured {
        --ha-label: 12px;
        --ha-value: 31px;
        --ha-tile-padding: 1px 8px;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        grid-row: span 1;
    }
    .ha-readings--quadrant .ha-readings__tile--featured dd { flex: none; max-width: 62%; margin: 0; }
    .ha-readings--quadrant .ha-readings__tile dd { margin-top: 0; }
    .ha-readings--quadrant .ha-readings__more { margin-top: 3px; }
</style>

<main class="ha-readings ha-readings--{{ $layout }}{{ $sparse ? ' ha-readings--sparse' : '' }}"
      style="--ha-columns: {{ $columns }}; --ha-full-row: {{ $fullRowHeight }}px">
    <h1>Home readings</h1>
    @if ($sensors)
        <dl class="ha-readings__grid">
            @foreach (array_slice($sensors, 0, $capacity) as $sensor)
                @php
                    $value = (string) ($sensor['value'] ?? 'Unavailable');
                    $isNumber = preg_match('/^([+−-]?\d+(?:[.,]\d+)*)(?:\h*(°[CF]|%|[kM]?W(?:h)?|[A-Z]{3}))?$/u', $value, $parts) === 1;
                    $state = strtolower($value);
                @endphp
                <div class="ha-readings__tile{{ $loop->first ? ' ha-readings__tile--featured' : '' }}">
                    <dt title="{{ $sensor['label'] }}">{{ $sensor['label'] }}</dt>
                    <dd title="{{ $value }}" @unless ($isNumber) class="ha-readings__value--text" @endunless>
                        @if ($state === 'on' || $state === 'off')
                            <span class="ha-readings__indicator{{ $state === 'on' ? ' ha-readings__indicator--on' : '' }}" aria-hidden="true"></span>
                        @endif
                        {{ $parts[1] ?? $value }}@if (isset($parts[2])) <span class="ha-readings__unit">{{ $parts[2] }}</span>@endif
                    </dd>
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
