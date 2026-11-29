<style>
    .energy { box-sizing:border-box; padding:12px; height:100%; font:16px/1.3 Arial,sans-serif; display:flex; flex-direction:column; gap:8px; }
    .energy h1 { margin:0; font-size:clamp(20px,5vw,32px); }
    .energy strong { font-size:clamp(25px,7vw,45px); }
    .energy .chart { display:flex; align-items:end; gap:8px; flex:1; min-height:0; }
    .energy .day { flex:1; min-width:0; display:flex; height:100%; flex-direction:column; justify-content:end; align-items:center; gap:3px; font-size:12px; }
    .energy .bar { width:70%; background:#555; min-height:1px; }
    .energy small { font-size:12px; color:#555; }
    @media (max-height:250px) { .energy { gap:4px; padding:8px; } }
</style>
