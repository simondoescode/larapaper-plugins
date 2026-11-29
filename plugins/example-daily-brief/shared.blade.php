<style>
    .brief { box-sizing:border-box; padding:14px; height:100%; display:flex; flex-direction:column; gap:10px; font:16px/1.3 Arial,sans-serif; color:#000; background:#fff; }
    .brief h1 { font-size:clamp(20px,5vw,34px); margin:0; }
    .brief .summary { border-bottom:2px solid #000; padding-bottom:6px; font-size:14px; }
    .brief .event { display:flex; gap:12px; padding:5px 0; border-bottom:1px solid #aaa; }
    .brief .event time { flex:0 0 52px; font-weight:700; }
    .brief .event span { overflow-wrap:anywhere; min-width:0; }
    @media (max-height:250px) { .brief { padding:8px; gap:4px; font-size:14px; } .brief .event { padding:3px 0; } }
</style>
