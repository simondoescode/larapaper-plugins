@php
    $today = is_array($data['today'] ?? null) ? $data['today'] : [];
    $week = is_array($data['week'] ?? null) ? array_slice(array_values(array_filter($data['week'],'is_array')),0,7) : [];
    $peak = max([1, ...array_map(static fn($day) => is_numeric($day['kwh'] ?? null) ? max(0,(float)$day['kwh']) : 0, $week)]);
@endphp
<div class="energy">
    <h1>Energy overview</h1>
    <div><strong>{{ is_numeric($today['kwh'] ?? null) ? number_format((float)$today['kwh'],1).' kWh' : '—' }}</strong> <span>today</span></div>
    @if(is_numeric($today['cost'] ?? null)) <div>£{{ number_format((float)$today['cost'],2) }} estimated cost</div> @endif
    @if(count($week))
        <div class="chart">
            @foreach($week as $day)
                <div class="day"><div class="bar" style="height:{{ max(0,min(85, (is_numeric($day['kwh'] ?? null) ? (float)$day['kwh'] : 0)/$peak*85)) }}%"></div><span>{{ $day['label'] ?? '—' }}</span></div>
            @endforeach
        </div>
    @else
        <div>No energy readings yet.</div>
    @endif
    <small>Illustrative sample data · not live usage</small>
</div>
