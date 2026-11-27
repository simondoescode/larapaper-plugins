<style>
    .calendar { box-sizing: border-box; padding: 24px 32px; font: 21px/1.3 system-ui, sans-serif; }
    .calendar h1 { margin: 0 0 12px; font-size: 36px; }
    .calendar-day { display: grid; grid-template-columns: 136px 1fr; gap: 18px; padding: 11px 0; border-top: 2px solid; }
    .calendar-day h2 { margin: 0; font-size: 21px; }
    .calendar-event { display: grid; grid-template-columns: 86px 1fr; gap: 10px; }
    .calendar-event + .calendar-event { margin-top: 4px; }
</style>

<main class="calendar">
    <h1>Family calendar</h1>
    @forelse ($data['days'] ?? [] as $day)
        <section class="calendar-day">
            <h2>{{ $day['label'] }}</h2>
            <div>
                @foreach ($day['events'] as $event)
                    <div class="calendar-event">
                        <span>{{ $event['time'] ?? 'All day' }}</span>
                        <span>{{ $event['title'] }}</span>
                    </div>
                @endforeach
            </div>
        </section>
    @empty
        <p>No plans this week.</p>
    @endforelse
</main>
