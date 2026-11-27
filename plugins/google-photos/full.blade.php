<style>
    .photo-frame {
        position: absolute;
        inset: 0;
        display: grid;
        place-items: center;
        overflow: hidden;
        background: #fff;
        font: 26px system-ui, sans-serif;
    }
    .photo-frame img {
        position: absolute;
        inset: 0;
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
</style>

<div class="photo-frame">
    @if (!empty($data['photo_url']))
        <img src="{{ $data['photo_url'] }}" alt="{{ $data['photo_alt'] ?? 'Album photo' }}">
    @else
        <p>No photos available.</p>
    @endif
</div>
