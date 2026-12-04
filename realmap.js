/* Real map for the home-page town explorer (v27).
   Streets and highways: OpenFreeMap (free, no key, commercial use OK, OpenStreetMap data).
   Mountains: hillshade from AWS Terrain Tiles (USGS 3DEP elevation, public domain).
   Drawn with MapLibre GL, loaded only when the explorer scrolls near the screen,
   so the page itself stays fast. Until it loads, or if it can't load, the original
   dot map stays in place. */
(function(){
  const svg=document.getElementById("map");
  if(!svg||typeof TOWNS==="undefined"||!TOWNS.length)return;
  const LIB="https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl";
  const STYLE="https://tiles.openfreemap.org/styles/liberty";
  const DEM="https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
  const FONT=["Noto Sans Regular"], FONT_B=["Noto Sans Bold"];
  let map=null, ready=false;
  // Extra room at the top so no town sits under the "Full map" button.
  const PAD={top:54,bottom:16,left:16,right:16};

  function bounds(){
    let w=180,e=-180,s=90,n=-90;
    TOWNS.forEach(t=>{w=Math.min(w,t.lng);e=Math.max(e,t.lng);s=Math.min(s,t.lat);n=Math.max(n,t.lat);});
    return [[w-.08,s-.06],[e+.08,n+.06]];
  }
  // Region colors are CSS variables; the map needs real color values.
  const colorCache={};
  function cssColor(c){
    if(colorCache[c])return colorCache[c];
    const el=document.createElement("span");el.style.color=c;el.style.display="none";document.body.appendChild(el);
    const v=getComputedStyle(el).color;el.remove();return colorCache[c]=v||"#5B1E2B";
  }
  function data(){
    const X=window.EXPLORER;const show=new Set((X?X.filtered():TOWNS).map(t=>t.name));const cur=X?X.selected:"";
    return {type:"FeatureCollection",features:TOWNS.map(t=>({type:"Feature",
      geometry:{type:"Point",coordinates:[t.lng,t.lat]},
      properties:{name:t.name,color:cssColor(regionColor(t.region)),show:show.has(t.name)?1:0,sel:t.name===cur?1:0}}))};
  }
  function update(){
    if(!ready)return;
    const src=map.getSource("towns");if(src)src.setData(data());
  }
  window.onMapRender=update;

  function loadLib(){
    return new Promise((res,rej)=>{
      if(window.maplibregl)return res();
      const css=document.createElement("link");css.rel="stylesheet";css.href=LIB+".css";document.head.appendChild(css);
      const s=document.createElement("script");s.src=LIB+".js";s.async=true;s.onload=res;s.onerror=rej;document.head.appendChild(s);
    });
  }

  function trimStyle(st){
    // Keep the map calm: drop shop/restaurant icons and building outlines, keep roads, highways,
    // water, parks, town and peak names.
    st.layers=st.layers.filter(l=>!/^poi|^building/.test(l.id)&&!(l["source-layer"]==="poi"));
    return st;
  }

  function init(){
    const wrap=svg.parentElement; // .mapwrap made by site.js
    const box=document.createElement("div");box.className="realmap";box.id="realmap";
    box.setAttribute("role","region");box.setAttribute("aria-label","Map of towns across northern Utah with roads and mountains");
    wrap.insertBefore(box,svg);
    fetch(STYLE).then(r=>r.json()).then(st=>{
      map=new maplibregl.Map({container:box,style:trimStyle(st),bounds:bounds(),fitBoundsOptions:{padding:PAD},
        minZoom:6.5,maxZoom:15,maxBounds:[[-114.2,40.6],[-109.9,42.7]],
        cooperativeGestures:true,attributionControl:{compact:true},dragRotate:false,pitchWithRotate:false,touchPitch:false});
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibregl.NavigationControl({showCompass:false}),"top-right");
      map.on("load",()=>{
        // Mountains: shaded relief under the roads and labels.
        map.addSource("dem",{type:"raster-dem",tiles:[DEM],encoding:"terrarium",tileSize:256,maxzoom:13,
          attribution:'Elevation: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">3DEP data courtesy of the U.S. Geological Survey</a>'});
        const firstWater=(map.getStyle().layers.find(l=>/^water/.test(l.id))||{}).id;
        map.addLayer({id:"hills",type:"hillshade",source:"dem",
          paint:{"hillshade-exaggeration":0.55,"hillshade-shadow-color":"#5a4a3c","hillshade-highlight-color":"#fffaf0","hillshade-accent-color":"#6e5c4b"}},firstWater);
        // Towns: same colors as the town list.
        map.addSource("towns",{type:"geojson",data:data()});
        map.addLayer({id:"town-dots",type:"circle",source:"towns",paint:{
          "circle-color":["get","color"],
          "circle-radius":["interpolate",["linear"],["zoom"],7,["case",["==",["get","sel"],1],8,5],11,["case",["==",["get","sel"],1],10,7]],
          "circle-stroke-color":["case",["==",["get","sel"],1],"#3F332B","#ffffff"],
          "circle-stroke-width":["case",["==",["get","sel"],1],2.5,1.5],
          "circle-opacity":["case",["==",["get","show"],1],1,.25],
          "circle-stroke-opacity":["case",["==",["get","show"],1],1,.25]}});
        map.addLayer({id:"town-names",type:"symbol",source:"towns",
          filter:["any",["==",["get","sel"],1],["all",["==",["get","show"],1],[">=",["zoom"],11]]],
          layout:{"text-field":["get","name"],"text-font":["case",["==",["get","sel"],1],["literal",FONT_B],["literal",FONT]],
            "text-size":["case",["==",["get","sel"],1],14,12],"text-offset":[0.9,0],"text-anchor":"left",
            "text-allow-overlap":["==",["get","sel"],1],"symbol-sort-key":["-",1,["get","sel"]]},
          paint:{"text-color":"#3F332B","text-halo-color":"#fffaf0","text-halo-width":1.6}});
        map.on("click","town-dots",e=>{const f=e.features&&e.features[0];if(f&&f.properties.show&&window.EXPLORER)window.EXPLORER.select(f.properties.name);});
        map.on("mouseenter","town-dots",()=>{map.getCanvas().style.cursor="pointer";});
        map.on("mouseleave","town-dots",()=>{map.getCanvas().style.cursor="";});
        ready=true;wrap.classList.add("real");
        // The box changes shape when the real map takes over (square on phones): refit the towns.
        requestAnimationFrame(()=>{map.resize();map.fitBounds(bounds(),{padding:PAD,animate:false});});
        // Credits start folded into the small (i) button instead of covering the map.
        const ab=box.querySelector(".maplibregl-ctrl-attrib");if(ab){ab.classList.remove("maplibregl-compact-show");ab.removeAttribute("open");}
        const rs=document.getElementById("mapReset");
        if(rs){rs.hidden=false;rs.onclick=()=>{map.fitBounds(bounds(),{padding:PAD});};}
      });
      map.on("error",ev=>{if(!ready&&ev&&ev.error&&/style/i.test(String(ev.error.message||""))){box.remove();}});
    }).catch(()=>{box.remove();});
  }

  function start(){
    loadLib().then(init).catch(()=>{});
  }
  // Load only when the explorer is near the screen, and after the page has finished loading.
  const go=()=>{
    const run=()=>("requestIdleCallback" in window?requestIdleCallback(start,{timeout:1500}):setTimeout(start,200));
    if(document.readyState==="complete")run();else window.addEventListener("load",run,{once:true});
  };
  if("IntersectionObserver" in window){
    const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();go();}},{rootMargin:"400px"});
    io.observe(svg);
  } else go();
})();
