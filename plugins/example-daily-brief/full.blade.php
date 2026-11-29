@php
    $events = is_array($data['events'] ?? null) ? $data['events'] : [];
    $events = array_values(array_filter($events, 'is_array'));
    $limit = in_array($size, ['half_horizontal','quadrant'], true) ? 3 : 6;
@endphp
<div class="brief">
    <h1>{{ $data['title'] ?? 'Daily brief' }}</h1>
    <div class="summary">{{ count($events) }} upcoming · {{ $data['date'] ?? 'Today' }}</div>
    @forelse(array_slice($events,0,$limit) as $event)
        <div class="event"><time>{{ $event['time'] ?? '—' }}</time><span>{{ $event['title'] ?? 'Untitled event' }}</span></div>
    @empty
        <div>No upcoming events.</div>
    @endforelse
    @if(count($events)>$limit)
        <div>+{{ count($events)-$limit }} more</div>
    @endif
</div>
