<style>
    .home { box-sizing: border-box; padding: 24px 32px; font: 21px/1.3 system-ui, sans-serif; }
    .home h1 { margin: 0 0 18px; font-size: 36px; }
    .home dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 28px; margin: 0; }
    .home dl > div { padding-top: 10px; border-top: 2px solid; }
    .home dd { margin: 0; font-size: 38px; font-weight: 700; }
</style>

<main class="home">
    <h1>Home readings</h1>
    @if (!empty($data['sensors']))
        <dl>
            @foreach ($data['sensors'] as $sensor)
                <div>
                    <dt>{{ $sensor['label'] }}</dt>
                    <dd>{{ $sensor['value'] ?? 'Unavailable' }}</dd>
                </div>
            @endforeach
        </dl>
    @else
        <p>No sensor readings available.</p>
    @endif
</main>
