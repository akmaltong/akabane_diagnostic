/* Akabane line icons (used instead of emoji). One sprite is added to the page,
   and KI('name') returns the markup for one icon: <svg class="k-ic">…</svg>.
   Drawn for this app, 24×24, stroke only, so they take the text colour. */
(function(){
  const P={
    calendar:'<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    users:'<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M15.5 5.3a3.3 3.3 0 0 1 0 6.4M17.5 14.8c2.2.6 3.6 2.4 4 5.2"/>',
    chat:'<path d="M4 5.5h16A1.5 1.5 0 0 1 21.5 7v9a1.5 1.5 0 0 1-1.5 1.5h-10l-5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z"/>',
    chart:'<path d="M4 4v16h16M8.5 16v-4M12.5 16V8M16.5 16v-6"/>',
    stetho:'<path d="M6 3v6a4 4 0 0 0 8 0V3M10 13v2a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="11" r="2"/>',
    refresh:'<path d="M19.5 10.5A7.8 7.8 0 0 0 5.6 6.3L4 8M4 3.5V8h4.5M4.5 13.5a7.8 7.8 0 0 0 13.9 4.2L20 16M20 20.5V16h-4.5"/>',
    logout:'<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 8l-4 4 4 4M6 12h10"/>',
    search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    user:'<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>',
    alert:'<path d="M12 3.5L2.8 19.5h18.4zM12 10v4M12 17h.01"/>',
    clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    edit:'<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
    share:'<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12"/>',
    download:'<path d="M12 3.5V15M7.5 10.5L12 15l4.5-4.5M5 17v1.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V17"/>',
    trash:'<path d="M4 6.5h16M9.5 6.5V4h5v2.5M6 6.5l1 13.5h10l1-13.5M10 10.5v6M14 10.5v6"/>',
    phone:'<path d="M6.5 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A16.5 16.5 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>',
    down:'<path d="M5 8h14l-7 9z"/>',
    up:'<path d="M5 16h14l-7-9z"/>',
    check:'<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.7 2.7L16 9.5"/>',
    x:'<circle cx="12" cy="12" r="8.5"/><path d="M9 9l6 6M15 9l-6 6"/>',
    link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    file:'<path d="M6 3.5h8l4.5 4.5v12.5H6zM14 3.5V8h4.5M9 13h6M9 16.5h6"/>',
    book:'<path d="M4 5.5c2.5-1 5.5-1 8 .8 2.5-1.8 5.5-1.8 8-.8v13c-2.5-1-5.5-1-8 .8-2.5-1.8-5.5-1.8-8-.8zM12 6.3v13.5"/>',
    mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    stop:'<rect x="6" y="6" width="12" height="12" rx="2"/>',
    gift:'<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8c-1-3-5-4-5-1.5S10.5 8 12 8c1.5 0 5 .5 5-1.5S13 5 12 8z"/>',
    clip:'<path d="M19 11.5l-7.2 7.2a4.5 4.5 0 0 1-6.4-6.4l7.8-7.8a3 3 0 0 1 4.3 4.3l-7.6 7.6a1.5 1.5 0 0 1-2.1-2.1l7-7"/>',
    note:'<path d="M5 3.5h14v17H5zM8.5 8h7M8.5 12h7M8.5 16h4"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    print:'<path d="M7 9V3.5h10V9M7 14h10v6.5H7z"/><path d="M7 16.5H5A1.5 1.5 0 0 1 3.5 15v-4.5A1.5 1.5 0 0 1 5 9h14a1.5 1.5 0 0 1 1.5 1.5V15a1.5 1.5 0 0 1-1.5 1.5h-2"/>',
    needle:'<path d="M19.5 4.5L7 17M5 19l2-2"/><circle cx="19.5" cy="4.5" r="1.3"/>',
    flame:'<path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-1.5-2-1.5-3C7 10 6 12.5 6 15a6 6 0 0 0 6 6z"/>',
    plane:'<path d="M21 4L3 11l6 2.5L11.5 20l3-4.5 4.5 3.5zM9 13.5L21 4"/>',
    copy:'<rect x="6" y="4.5" width="12" height="16" rx="1.5"/><path d="M9.5 3h5v3h-5zM9 11h6M9 14.5h6"/>',
    hand:'<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7c-2.5 0-4-1-5.5-3L2.8 14.5a1.5 1.5 0 0 1 2.4-1.8L8 15"/>',
    sparkle:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
    gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
    leaf:'<path d="M5 19c0-8 5-14 15-15-1 10-7 15-15 15zM5 19l8-8"/>',
    home:'<path d="M3.5 11L12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
    heart:'<path d="M12 20s-7.5-4.5-7.5-10A4.2 4.2 0 0 1 12 7.3 4.2 4.2 0 0 1 19.5 10C19.5 15.5 12 20 12 20z"/>',
    compass:'<circle cx="12" cy="12" r="8.5"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    hourglass:'<path d="M7 3.5h10M7 20.5h10M8 3.5v2.5l4 6 4-6V3.5M8 20.5V18l4-6 4 6v2.5"/>',
    lock:'<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    bell:'<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
    install:'<rect x="6.5" y="2.5" width="11" height="19" rx="2"/><path d="M12 7v7M9.5 11.5L12 14l2.5-2.5M11 18.5h2"/>',
    sliders:'<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    cloud:'<path d="M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 3.8 3.8 0 0 1-.5 7.5z"/>',
    save:'<path d="M5 3.5h11l3.5 3.5v13.5H5zM8 3.5v5h7v-5M8 20.5v-6h8v6"/>',
    box:'<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5l8.5 4 8.5-4M12 11.5v9"/>',
    eye:'<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    mail:'<rect x="3" y="5.5" width="18" height="13" rx="1.5"/><path d="M3.5 6.5L12 13l8.5-6.5"/>',
    pill:'<path d="M10.5 20.5a4.6 4.6 0 0 1-6.5-6.5l6-6a4.6 4.6 0 0 1 6.5 6.5zM7 11l6 6"/>',
    smile:'<circle cx="12" cy="12" r="8.5"/><path d="M8.8 14.3a4.2 4.2 0 0 0 6.4 0M9.3 9.8h.01M14.7 9.8h.01"/>',
    bone:'<path d="M8.5 15.5l7-7M7 13.5a2.2 2.2 0 1 0-1.6 3.8 2.2 2.2 0 1 0 3.8-1.6M17 10.5a2.2 2.2 0 1 0 1.6-3.8 2.2 2.2 0 1 0-3.8 1.6"/>',
    spiral:'<path d="M12 12a1.6 1.6 0 1 1 1.6-1.6A3.2 3.2 0 1 1 8.8 12a4.8 4.8 0 1 1 4.8 4.8A6.4 6.4 0 1 1 19.4 9"/>',
    drop:'<path d="M12 3.5s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
    yinyang:'<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a4.25 4.25 0 0 1 0 8.5 4.25 4.25 0 0 0 0 8.5"/><circle cx="12" cy="7.75" r=".9"/><circle cx="12" cy="16.25" r=".9"/>'
  };
  window.KI_PATHS=P;
  window.KI=function(n,extra){return '<svg class="k-ic'+(extra?' '+extra:'')+'" viewBox="0 0 24 24" aria-hidden="true"><use href="#ki-'+n+'"/></svg>'};
  /* Ring «8 из 12»: how many meridians are in the norm. */
  window.KRing=function(n,total,size){
    size=size||88;const r=34,c=2*Math.PI*r,f=total?Math.max(0,Math.min(1,n/total)):0;
    return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 88 88" role="img" aria-label="'+n+' / '+total+'">'
      +'<circle cx="44" cy="44" r="34" fill="none" stroke="var(--k-border2)" stroke-width="7"/>'
      +(f>0?'<circle cx="44" cy="44" r="34" fill="none" stroke="var(--k-accent)" stroke-width="7" stroke-linecap="round" stroke-dasharray="'+(c*f).toFixed(1)+' '+c.toFixed(1)+'" transform="rotate(-90 44 44)"/>':'')
      +'<text x="44" y="47" text-anchor="middle" class="k-ring-n">'+n+'</text>'
      +'<text x="44" y="62" text-anchor="middle" class="k-ring-s">/ '+total+'</text></svg>';
  };
  function add(){
    if(document.getElementById('ki-sprite'))return;
    const d=document.createElement('div');
    d.innerHTML='<svg id="ki-sprite" xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">'+Object.keys(P).map(k=>'<symbol id="ki-'+k+'" viewBox="0 0 24 24">'+P[k]+'</symbol>').join('')+'</svg>';
    document.body.insertBefore(d.firstChild,document.body.firstChild);
  }
  if(document.body)add();else document.addEventListener('DOMContentLoaded',add);
})();
