@php
/*
 * FAMILY CALENDAR — LaraPaper / TRMNL OG 2-bit
 * Blade, Remove bleed margin ON, Dark Mode OFF.
 * Paste into Full markup. Leave the other layout tabs empty to use this template.
 * Polling URL #1: existing private Google Calendar .ics
 * Polling URL #2: replace the old Open-Meteo daily URL with this hourly URL:
 * https://api.open-meteo.com/v1/forecast?latitude=51.1091&longitude=-0.1872&hourly=temperature_2m,precipitation_probability,weather_code&timezone=Europe%2FLondon&forecast_days=1
 * It supplies hourly conditions for TODAY only (five checkpoints: 06/10/14/18/22).
 *
 * One PHP block avoids cross-scope Blade compilation errors.
 */
$renderFamilyCalendar = static function (array $payload, array $trmnlContext, string $layout): void {
    $layout = match ($layout) {
        'half_horizontal', 'half_vertical', 'quadrant' => $layout,
        default => 'full',
    };
    $e = static fn ($v): string => htmlspecialchars((string) $v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    // Always use Crawley's UK timezone; avoids an account's UTC timezone
    // shifting UK all-day events into the wrong calendar day.
    $tz = new \DateTimeZone('Europe/London');
    $timestamp = $trmnlContext['system']['timestamp_utc'] ?? null;
    $now = new \DateTimeImmutable('now', $tz);
    if (is_int($timestamp)) {
        $now = $now->setTimestamp($timestamp);
    }
    $today = $now->setTime(0, 0, 0);

    // Two polling URLs are wrapped in IDX_0 and IDX_1; one URL isn't wrapped.
    $calendarData = $payload['ical'] ?? $payload['IDX_0']['ical'] ?? [];
    $forecast = $payload['hourly'] ?? $payload['IDX_1']['hourly'] ?? null;
    foreach ($payload as $part) {
        if (!is_array($part)) { continue; }
        if (isset($part['ical']) && is_array($part['ical'])) { $calendarData = $part['ical']; }
        if (isset($part['hourly']['time']) && is_array($part['hourly']['time'])) { $forecast = $part['hourly']; }
    }

    // Date-only values are calendar dates, not instants to be timezone-shifted.
    // This prevents all-day entries crossing to the previous/next UK day.
    $calendarDate = static function ($raw) use ($tz): ?\DateTimeImmutable {
        if (!is_scalar($raw)) { return null; }
        $value = trim((string) $raw);
        // Date-only strings are never converted between timezones.
        if (preg_match('/^(\d{4})-?(\d{2})-?(\d{2})$/', $value, $m)) {
            $date = \DateTimeImmutable::createFromFormat('!Y-m-d', "$m[1]-$m[2]-$m[3]", $tz);
            return $date instanceof \DateTimeImmutable ? $date : null;
        }
        // An all-day event normalised to e.g. 23:00Z belongs to the NEXT UK day.
        try {
            $instant = (new \DateTimeImmutable($value))->setTimezone($tz);
            return $instant->setTime(0, 0);
        } catch (\Throwable $error) { return null; }
    };

    $events = [];
    foreach ($calendarData as $raw) {
        if (!is_array($raw) || empty($raw['DTSTART'])) { continue; }
        try {
            $startRaw = (string) $raw['DTSTART'];
            $endRaw = (string) ($raw['DTEND'] ?? '');
            $allDay = filter_var($raw['all_day'] ?? false, FILTER_VALIDATE_BOOLEAN)
                || (bool) preg_match('/^(\d{8}|\d{4}-\d{2}-\d{2})$/', $startRaw);

            if ($allDay) {
                $start = $calendarDate($startRaw);
                $end = $calendarDate($endRaw);
                if (!$start) { continue; }
                if (!$end || $end <= $start) { $end = $start->modify('+1 day'); }
            } else {
                $start = (new \DateTimeImmutable($startRaw))->setTimezone($tz);
                $end = $endRaw !== '' ? (new \DateTimeImmutable($endRaw))->setTimezone($tz) : null;
                if (!$end || $end <= $start) { $end = $start->modify('+1 hour'); }
            }
            $title = trim((string) ($raw['SUMMARY'] ?? ''));
            $events[] = ['title' => $title !== '' ? $title : 'Untitled event',
                'start' => $start, 'end' => $end, 'all_day' => $allDay];
        } catch (\Throwable $error) { continue; }
    }
    usort($events, static fn ($a, $b): int => $a['start'] <=> $b['start']);
    $onDay = static fn ($event, $day): bool =>
        $event['start'] < $day->modify('+1 day') && $event['end'] > $day;
    $forDay = static fn ($day): array => array_values(array_filter(
        $events, static fn ($event): bool => $onDay($event, $day)
    ));

    $todayEvents = $forDay($today);
    $allDay = array_values(array_filter($todayEvents, static fn ($ev) => $ev['all_day']));
    $timed = array_values(array_filter($todayEvents, static fn ($ev) => !$ev['all_day']));
    // Reserve room for the overflow count on busy days and the compact forecast in a quadrant.
    $maxVisible = match ($layout) {
        'quadrant' => 2,
        default => count($todayEvents) > 4 ? 3 : 4,
    };
    $visibleAllDay = array_slice($allDay, 0, min(2, $maxVisible));
    $visibleTimed = array_slice($timed, 0, max(0, $maxVisible - count($visibleAllDay)));
    $hidden = count($todayEvents) - count($visibleAllDay) - count($visibleTimed);

    // Open-Meteo hourly timestamps are LOCAL wall-clock times because the URL
    // explicitly sets timezone=Europe/London. Do not reconvert them from UTC.
    // Only retain today's five checkpoints. A missing hour gets a dash, never
    // another day's weather.
    $todayKey = $today->format('Y-m-d');
    $hourlyByTime = [];
    if (is_array($forecast) && is_array($forecast['time'] ?? null)) {
        foreach ($forecast['time'] as $i => $value) {
            if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:00$/', $value)) { continue; }
            if (substr($value, 0, 10) !== $todayKey) { continue; }
            $hourlyByTime[$value] = [
                'code' => $forecast['weather_code'][$i] ?? null,
                'temp' => $forecast['temperature_2m'][$i] ?? null,
                'rain' => $forecast['precipitation_probability'][$i] ?? null,
            ];
        }
    }
    $weatherHours = [6, 10, 14, 18, 22];

    $symbol = static function ($code): string {
        $code = is_numeric($code) ? (int) $code : -1;
        return match (true) {
            $code === 0 => 'sun',
            $code === 1 || $code === 2 => 'partly',
            $code === 3 => 'cloud',
            $code === 45 || $code === 48 => 'fog',
            $code >= 51 && $code <= 67 => 'rain',
            $code >= 71 && $code <= 77 => 'snow',
            $code >= 80 && $code <= 82 => 'rain',
            $code >= 85 && $code <= 86 => 'snow',
            $code >= 95 && $code <= 99 => 'storm',
            default => 'cloud',
        };
    };

    // Inline vector graphics (no emoji font, no CDN, no third-party icon requests).
    $icons = [
        'sun' => '<circle cx="16" cy="16" r="5"/><path d="M16 2v5M16 25v5M2 16h5M25 16h5M6.1 6.1l3.5 3.5M22.4 22.4l3.5 3.5M25.9 6.1l-3.5 3.5M9.6 22.4l-3.5 3.5"/>',
        'cloud' => '<path d="M8 24H24a6 6 0 0 0 0-12 9 9 0 0 0-17-1A6.5 6.5 0 0 0 8 24Z"/>',
        'partly' => '<path d="M10 4V2M3.8 9.3 2 8M6.2 4.6 5 3.2M16 6l1.4-2M7 15H4"/><circle cx="11" cy="10" r="5"/><path d="M10 25h15a5.5 5.5 0 0 0-.5-11A8 8 0 0 0 9 15a5.1 5.1 0 0 0 1 10Z" fill="white"/>',
        'rain' => '<path d="M8 20h16a6 6 0 0 0 0-12 9 9 0 0 0-17-1A6.5 6.5 0 0 0 8 20Z"/><path d="m10 24-2 5m10-5-2 5m10-5-2 5"/>',
        'snow' => '<path d="M8 20h16a6 6 0 0 0 0-12 9 9 0 0 0-17-1A6.5 6.5 0 0 0 8 20Z"/><path d="M11 24v6m-3-3h6M22 24v6m-3-3h6"/>',
        'fog' => '<path d="M7 17h18a6 6 0 0 0-1-12A9 9 0 0 0 7 7a5 5 0 0 0 0 10Z"/><path d="M4 23h24M7 28h18"/>',
        'storm' => '<path d="M8 19h16a6 6 0 0 0 0-12 9 9 0 0 0-17-1A6.5 6.5 0 0 0 8 19Z"/><path d="m17 20-5 7h5l-2 4 9-10h-6l2-3"/>',
    ];
    $weatherIcon = static fn ($code): string =>
        '<svg class="fc-icon" viewBox="0 0 32 32" width="30" height="30" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" fill="none" stroke="#000" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">'
        .$icons[$symbol($code)].'</svg>';

    $batteryValue = null;
    foreach ([
        $trmnlContext['percent_charged'] ?? null,
        $trmnlContext['battery_percentage'] ?? null,
        $trmnlContext['batteryPercent'] ?? null,
        $trmnlContext['device']['percent_charged'] ?? null,
        $trmnlContext['device']['battery_percentage'] ?? null,
        $payload['percent_charged'] ?? null,
        $payload['battery_percentage'] ?? null,
    ] as $candidate) {
        if (is_numeric($candidate)) {
            $batteryValue = max(0, min(100, (int) round((float) $candidate)));
            break;
        }
    }
    $batteryCharging = false;
    foreach ([
        $trmnlContext['battery_charging'] ?? null,
        $trmnlContext['charging'] ?? null,
        $trmnlContext['device']['battery_charging'] ?? null,
        $trmnlContext['device']['charging'] ?? null,
        $payload['battery_charging'] ?? null,
    ] as $candidate) {
        if ($candidate !== null) {
            $batteryCharging = filter_var($candidate, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
            $batteryCharging = $batteryCharging === null ? false : $batteryCharging;
            break;
        }
    }
    // Lucide battery icon shapes are inlined, avoiding any external webfont,
    // JavaScript or CDN dependency in LaraPaper's e-ink renderer.
    $batteryIcon = static function (?int $level, bool $charging = false): string {
        // Lucide's rounded battery body and terminal, using 24x24 geometry.
        $body = '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2"/>';
        if ($charging) {
            // Bolt symbol, in the familiar Lucide line style.
            $detail = '<path d="m11 8-3 5h4l-1 4 5-6h-4l1-3"/>';
        } elseif ($level === null) {
            $detail = '';  // Unknown battery: neutral outline, never imply 0%.
        } elseif ($level <= 10) {
            $detail = '<path d="M10 10v3"/><path d="M10 15h.01"/>';
        } elseif ($level < 34) {
            $detail = '<path d="M6 11v2"/>';
        } elseif ($level < 67) {
            $detail = '<path d="M6 11v2M10 11v2"/>';
        } else {
            $detail = '<path d="M6 11v2M10 11v2M14 11v2"/>';
        }
        return '<svg class="fc-battery-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
            .$body.$detail.'</svg>';
    };
    $batteryLabel = $batteryValue === null ? '–' : $batteryValue.'%';

    echo <<<'HTML'
<style>
/* Size the calendar to its LaraPaper view. */
.fc, .fc * { box-sizing:border-box!important; }
.fc { display:flex!important; position:relative!important; container:family-calendar / inline-size; width:100%!important; max-width:800px!important; height:480px!important; max-height:100%!important; overflow:hidden!important; margin:0!important; padding:0!important; color:#000!important; background:#fff!important; font-family:Arial,Helvetica,sans-serif!important; }
.fc-main {
    --fc-header-height:132px;
    --fc-header-title-top:22px;
    --fc-event-inset:24px;
    --fc-event-top-gap:16px;
    --fc-weather-inset:20px;
    --fc-weather-height:135px;
    position:relative!important; flex:1 1 0!important; min-width:0!important; height:100%!important; overflow:hidden!important; background:#fff!important;
}
.fc-today-head { position:absolute!important; top:0; left:0; right:0; height:var(--fc-header-height); background:#000!important; color:#fff!important; overflow:hidden!important; }
.fc-side { position:relative!important; flex:0 0 37%!important; height:100%!important; overflow:hidden!important; border-left:2px solid #777; background:#fff!important; }
/* Black Today hero header, events and a weather panel. */
.fc-title { position:absolute!important; top:var(--fc-header-title-top); left:var(--fc-event-inset); margin:0!important; padding:0!important; color:#fff!important; font-size:57px!important; line-height:67px!important; font-weight:800!important; letter-spacing:-1.9px; }
.fc-date { position:absolute!important; left:calc(var(--fc-event-inset) + 2px); top:calc(var(--fc-header-height) - 36px); font-size:17px; line-height:22px; font-weight:700; color:#fff!important; }
.fc-events { position:absolute!important; top:calc(var(--fc-header-height) + var(--fc-event-top-gap)); left:var(--fc-event-inset); right:var(--fc-event-inset); bottom:calc(var(--fc-weather-height) + 25px); overflow:hidden!important; z-index:2; }
.fc-event { display:flex!important; align-items:center!important; gap:12px; height:42px; padding:4px 8px; overflow:hidden; border-bottom:1px solid #888; }
.fc-event--all { height:39px; padding:4px 9px; border:1px solid #666; border-left:5px solid #000; border-radius:7px; margin-bottom:4px; background:#ddd!important; }
.fc-event-time { flex:0 0 72px; width:72px; font-size:14px; line-height:16px; font-weight:800; white-space:nowrap; color:#111; }
.fc-event-time span { display:block; color:#333; font-size:11px; line-height:13px; font-weight:700; }
.fc-event--all .fc-event-time { color:#111; font-size:11px; text-transform:uppercase; }
.fc-event-title { flex:1; min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; color:#000; font-size:19px; line-height:23px; font-weight:800; }
.fc-empty { padding:13px 1px; }
.fc-empty-title { font-size:22px; line-height:27px; font-weight:800; }
.fc-empty-text { font-size:15px; line-height:20px; margin-top:6px; color:#222; font-weight:600; }
.fc-overflow { display:block; margin-top:7px; font-size:13px; line-height:16px; font-weight:800; color:#222; }
/* Framed hourly weather module, reserved at the bottom; cannot collide with events. */
.fc-hourly { position:absolute!important; bottom:12px; left:var(--fc-weather-inset); right:var(--fc-weather-inset); height:var(--fc-weather-height); border:2px solid #222!important; border-radius:9px; background:#fff!important; z-index:3; overflow:hidden!important; }
.fc-hourly-head { display:flex!important; align-items:center!important; justify-content:space-between!important; gap:5px; height:28px; padding:0 10px; background:#ddd!important; border-bottom:1px solid #888; }
.fc-hourly-title { font-size:12px; line-height:17px; font-weight:800; text-transform:uppercase; white-space:nowrap; }
.fc-hourly-key { font-size:10px; line-height:14px; font-weight:700; color:#222; white-space:nowrap; }
.fc-hourly-grid { display:grid!important; grid-template-columns:repeat(5,minmax(0,1fr)); gap:0; margin-top:5px; padding:0 7px; width:100%; }
.fc-hour { display:flex!important; flex-direction:column!important; align-items:center!important; gap:2px; min-width:0; border-right:1px solid #aaa; text-align:center; }
.fc-hour:last-child { border-right:0; }
.fc-hour-time { font-size:12px; line-height:16px; font-weight:800; white-space:nowrap; }
.fc-icon { display:block; flex:none; width:27px; height:27px; }
.fc-hour-temp { font-size:18px; line-height:21px; font-weight:800; white-space:nowrap; }
.fc-hour-rain { font-size:11px; line-height:14px; font-weight:700; color:#333; white-space:nowrap; }
.fc-hour-missing { height:27px; line-height:27px; font-size:19px; font-weight:700; color:#555; }
/* Sidebar: rolling seven days starting tomorrow, no separate forecast. */
.fc-side-heading { position:absolute!important; top:38px; left:20px; right:17px; font-size:27px; line-height:34px; font-weight:800; letter-spacing:-.5px; }
.fc-side-subheading { position:absolute!important; top:74px; left:21px; right:17px; font-size:12px; line-height:16px; font-weight:700; color:#333; }
.fc-side-rule { position:absolute!important; top:97px; left:21px; right:17px; height:2px; background:#777; }
.fc-coming { position:absolute!important; top:108px; left:21px; right:17px; bottom:68px; overflow:hidden!important; }
.fc-upcoming-day { min-height:43px; padding:8px 0; display:flex!important; align-items:flex-start!important; gap:14px; border-bottom:1px solid #ddd; }
.fc-upcoming-date { flex:0 0 57px; width:57px; padding-right:8px; border-right:2px solid #888; }
.fc-upcoming-dayname { font-size:16px; line-height:19px; font-weight:800; color:#000; }
.fc-upcoming-date-sub { font-size:12px; line-height:15px; font-weight:700; color:#333; }
.fc-upcoming-detail { flex:1; min-width:0; }
.fc-upcoming-title { font-size:14px; line-height:18px; font-weight:800; color:#000; white-space:normal; overflow-wrap:anywhere; }
.fc-upcoming-event + .fc-upcoming-event { margin-top:8px; }
.fc-upcoming-meta { font-size:12px; line-height:15px; font-weight:700; color:#333; }
.fc-upcoming-muted { color:#555; font-weight:700; }
.fc-no-upcoming { font-size:15px; line-height:20px; color:#222; font-weight:700; margin-top:10px; }
/* Simple single-row footer; the source label is intentionally removed. */
.fc-footer { position:absolute!important; bottom:11px; left:21px; right:17px; height:39px; padding-top:6px; border-top:2px solid #888; display:flex!important; align-items:center!important; justify-content:space-between!important; gap:10px; font-size:11px; font-weight:800; line-height:18px; text-transform:uppercase; color:#222; overflow:hidden!important; }
.fc-footer-left { flex:none; white-space:nowrap; }
.fc-battery { display:flex!important; align-items:center!important; justify-content:flex-end!important; gap:4px; white-space:nowrap; flex:none; }
.fc-battery-icon { display:block!important; width:26px; height:26px; flex:none; }
.fc-battery-text { font-size:12px; line-height:16px; font-weight:800; color:#111; }
/* A mashup slot can be narrow even when the display viewport is 800px wide. */
@container family-calendar (max-width:520px) {
    .fc-main {
        --fc-header-height:118px;
        --fc-header-title-top:14px;
        --fc-event-inset:16px;
        --fc-event-top-gap:10px;
        --fc-weather-inset:12px;
        --fc-weather-height:126px;
    }
    .fc-side { display:none!important; }
}
/* Both shallow slots use the title and date on one line. */
.fc--half_horizontal .fc-main,
.fc--quadrant .fc-main {
    --fc-header-height:50px;
    --fc-event-inset:12px;
    --fc-event-top-gap:6px;
}
.fc--half_horizontal .fc-today-head,
.fc--quadrant .fc-today-head {
    display:flex!important;
    align-items:center;
    justify-content:space-between;
    gap:8px;
    padding:0 var(--fc-event-inset);
}
.fc--half_horizontal .fc-title,
.fc--quadrant .fc-title {
    position:static!important;
    font-size:30px!important;
    line-height:1.1!important;
    letter-spacing:-.5px;
}
.fc--half_horizontal .fc-date,
.fc--quadrant .fc-date { position:static!important; font-size:13px; line-height:17px; }

/* Use the width of a horizontal slot to keep today's events beside the forecast. */
.fc--half_horizontal .fc-main { --fc-weather-width:42%; }
.fc--half_horizontal .fc-events { right:calc(var(--fc-weather-width) + 2 * var(--fc-event-inset)); bottom:10px; }
.fc--half_horizontal .fc-event { height:32px; padding-block:1px; }
.fc--half_horizontal .fc-event--all { margin-bottom:2px; }
.fc--half_horizontal .fc-event-title { font-size:17px; line-height:21px; }
.fc--half_horizontal .fc-hourly {
    top:calc(var(--fc-header-height) + var(--fc-event-top-gap));
    right:var(--fc-event-inset);
    bottom:10px;
    left:auto;
    width:var(--fc-weather-width);
    height:auto;
}
.fc--half_horizontal .fc-hourly-grid { margin-top:12px; }

/* Reserve space for two event rows, their overflow count, and all five weather hours. */
.fc--quadrant .fc-main { --fc-weather-inset:10px; --fc-weather-height:88px; }
.fc--quadrant .fc-events { bottom:calc(var(--fc-weather-height) + 13px); }
.fc--quadrant .fc-event { gap:7px; height:24px; padding:2px 5px; }
.fc--quadrant .fc-event--all { margin-bottom:2px; border-left-width:4px; border-radius:4px; }
.fc--quadrant .fc-event-time { flex-basis:59px; width:59px; font-size:11px; line-height:14px; }
.fc--quadrant .fc-event-time span { display:none; }
.fc--quadrant .fc-event-title { font-size:14px; line-height:18px; }
.fc--quadrant .fc-overflow { margin-top:2px; font-size:11px; line-height:14px; }
.fc--quadrant .fc-empty { padding:7px 1px; }
.fc--quadrant .fc-empty-title { font-size:16px; line-height:21px; }
.fc--quadrant .fc-empty-text { margin-top:3px; font-size:12px; line-height:16px; }
.fc--quadrant .fc-hourly { bottom:8px; border-radius:6px; }
.fc--quadrant .fc-hourly-head { height:19px; padding:0 7px; }
.fc--quadrant .fc-hourly-title { font-size:10px; line-height:13px; }
.fc--quadrant .fc-hourly-key { font-size:9px; line-height:12px; }
.fc--quadrant .fc-hourly-grid { margin-top:2px; padding:0 4px; }
.fc--quadrant .fc-hour { gap:1px; }
.fc--quadrant .fc-hour-time,
.fc--quadrant .fc-hour-rain { font-size:10px; line-height:12px; }
.fc--quadrant .fc-icon,
.fc--quadrant .fc-hour-missing { width:18px; height:18px; line-height:18px; }
.fc--quadrant .fc-hour-temp { font-size:14px; line-height:16px; }
</style>
HTML;
    echo '<div class="view view--'.$layout.'" style="width:100%;height:100%;padding:0!important;margin:0!important;overflow:hidden!important">';
    echo '<div class="fc fc--'.$layout.'"><main class="fc-main">';
    echo '<header class="fc-today-head"><h1 class="fc-title">Today</h1><div class="fc-date">'.$e($today->format('l j F Y')).'</div></header>';
    echo '<div class="fc-events">';
    foreach ($visibleAllDay as $event) {
        echo '<div class="fc-event fc-event--all"><div class="fc-event-time">All day</div><div class="fc-event-title">'.$e($event['title']).'</div></div>';
    }
    foreach ($visibleTimed as $event) {
        $startLabel = $event['start'] < $today ? 'ONGOING' : $event['start']->format('H:i');
        $endLabel = $event['end'] > $today->modify('+1 day') ? 'CONTINUES' : $event['end']->format('H:i');
        echo '<div class="fc-event"><div class="fc-event-time">'.$e($startLabel).'<span>'.$e($endLabel).'</span></div><div class="fc-event-title">'.$e($event['title']).'</div></div>';
    }
    if ($todayEvents === []) {
        echo '<div class="fc-empty"><div class="fc-empty-title">Nothing planned today.</div>'
            .'<div class="fc-empty-text">A little room to slow down.</div></div>';
    }
    if ($hidden > 0) { echo '<span class="fc-overflow">+'.$hidden.' more events today</span>'; }
    echo '</div>';
    echo '<section class="fc-hourly"><div class="fc-hourly-head"><span class="fc-hourly-title">Today’s weather</span>'
        .'<span class="fc-hourly-key">Crawley · rain chance</span></div><div class="fc-hourly-grid">';
    foreach ($weatherHours as $hour) {
        $time = sprintf('%02d:00', $hour);
        $w = $hourlyByTime[$todayKey.'T'.$time] ?? null;
        echo '<div class="fc-hour"><div class="fc-hour-time">'.$e($time).'</div>';
        if ($w !== null) {
            if (is_numeric($w['code'])) { echo $weatherIcon($w['code']); }
            else { echo '<div class="fc-hour-missing">–</div>'; }
            $temp = is_numeric($w['temp']) ? round((float) $w['temp']).'°' : '–';
            $rain = is_numeric($w['rain']) ? round((float) $w['rain']).'%' : '–';
            echo '<div class="fc-hour-temp">'.$e($temp).'</div><div class="fc-hour-rain">'.$e($rain).'</div>';
        } else {
            echo '<div class="fc-hour-missing">–</div><div class="fc-hour-temp">–</div><div class="fc-hour-rain">–</div>';
        }
        echo '</div>';
    }
    echo '</div></section></main>';

    if ($layout !== 'full') {
        echo '</div></div>';
        return;
    }

    $comingDays = [];
    for ($i = 1; $i <= 7; $i++) {
        $day = $today->modify("+$i days");
        $dayEvents = $forDay($day);
        if ($dayEvents === []) { continue; }
        $comingDays[] = ['date' => $day, 'events' => $dayEvents];
    }

    echo '<aside class="fc-side"><div class="fc-side-heading">Coming up</div>';
    echo '<div class="fc-side-subheading">'.'From tomorrow · in date order'.'</div><div class="fc-side-rule"></div>';

    echo '<div class="fc-coming">';
    if ($comingDays === []) {
        echo '<div class="fc-no-upcoming">Nothing planned in the next 7 days.</div>';
    } else {
        foreach ($comingDays as $day) {
            $d = $day['date'];
            $items = $day['events'];
            echo '<div class="fc-upcoming-day"><div class="fc-upcoming-date"><div class="fc-upcoming-dayname">'.$e($d->format('D')).'</div><div class="fc-upcoming-date-sub">'.$e($d->format('j M')).'</div></div><div class="fc-upcoming-detail">';
            if ($items !== []) {
                foreach ($items as $item) {
                    $subtitle = $item['all_day'] ? 'All day' : ($item['start'] < $d ? 'Ongoing' : $item['start']->format('H:i'));
                    if (!$item['all_day']) {
                        $subtitle .= $item['end'] > $d->modify('+1 day') ? ' · continues' : ' – '.$item['end']->format('H:i');
                    }
                    echo '<div class="fc-upcoming-event"><div class="fc-upcoming-title">'.$e($item['title']).'</div>';
                    echo '<div class="fc-upcoming-meta">'.$e($subtitle).'</div></div>';
                }
            } else {
                echo '<div class="fc-upcoming-title fc-upcoming-muted">No plans</div>';
            }
            echo '</div></div>';
        }
    }
    echo '</div><footer class="fc-footer"><span class="fc-footer-left">Updated '.$e($now->format('H:i')).'</span><span class="fc-battery">'.$batteryIcon($batteryValue, $batteryCharging).'<span class="fc-battery-text">'.$e($batteryLabel).'</span></span></footer></aside></div></div>';
};
$renderFamilyCalendar(
    is_array($data ?? null) ? $data : [],
    is_array($trmnl ?? null) ? $trmnl : [],
    $size ?? 'full',
);
@endphp
