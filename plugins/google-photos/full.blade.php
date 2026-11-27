<style>
  .family-photo-view {
    width: 100%;
    height: 100%;
  }

  .family-photo-frame {
    position: relative;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    flex: 1 1 auto;
    overflow: hidden;
    background: #fff;
  }

  .family-photo-frame > img {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center;
    filter: url(#family-photo-eink);
  }
</style>

<div class="view view--{{ ($size ?? '') ?: 'full' }} family-photo-view">
  <div class="family-photo-frame">
    @if (!empty($data['photo_url']))
      <svg xmlns="http://www.w3.org/2000/svg"
           width="0" height="0"
           style="position: absolute"
           aria-hidden="true">
        <defs>
          <filter id="family-photo-eink"
                  x="-5%" y="-5%"
                  width="110%" height="110%"
                  color-interpolation-filters="sRGB">
            <feColorMatrix type="saturate" values="0" result="gray" />

            <feComponentTransfer in="gray" result="toned">
              <feFuncR type="table" tableValues="0 .20 .39 .56 .73 .87 1" />
              <feFuncG type="table" tableValues="0 .20 .39 .56 .73 .87 1" />
              <feFuncB type="table" tableValues="0 .20 .39 .56 .73 .87 1" />
            </feComponentTransfer>

            <feConvolveMatrix
              in="toned"
              order="3"
              kernelMatrix="0 -0.08 0
                            -0.08 1.32 -0.08
                            0 -0.08 0"
              preserveAlpha="true" />
          </filter>
        </defs>
      </svg>

      <img class="image image-dither"
           src="{{ $data['photo_url'] }}"
           alt="{{ $data['photo_alt'] ?? 'Family photo' }}">
    @else
      <div style="position: absolute; inset: 0; display: grid; place-items: center; color: #000">
        No photo URL available
      </div>
    @endif
  </div>
</div>
