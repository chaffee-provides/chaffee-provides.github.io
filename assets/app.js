/* Chaffee Provides: shared chrome, data loading and helpers.
   Data comes from data/chaffee-provides.json, the export the Colorado Open Food Web builds for this site
   (see docs/EXPORTS.md in that repo). Do not edit the data files by hand: run scripts/sync_data.py. */
(function(){
  "use strict";
  var ROOT = document.documentElement.getAttribute("data-root") || ".";

  // ---- settings you may need to change -------------------------------------------------------
  var CONFIG = {
    draft: false,                     // true shows the "prototype" banner; keep false on the live site
    contactEmail: "info@guidestonecolorado.org",
    forms: { suggest: "", add: "" },  // Google Form addresses; until set, the buttons open an email instead
    supportedFormat: 3                // export format_version this site understands
  };

  // What a pin or card is: the business's own category. Colors come from site.css (--t-*).
  // Pickup points use the owner's color with a 📍 symbol, so they are never a separate "type" to filter by.
  var GROUPS = {
    farm:    { label:"Farms", single:"Farm",           emoji:"🥬", color:"var(--t-farm)",       hex:"#2f6b3c" },
    ranch:   { label:"Ranches", single:"Ranch",         emoji:"🐄", color:"var(--t-ranch)",      hex:"#8a5a3c" },
    orchard: { label:"Orchards", single:"Orchard",        emoji:"🍎", color:"var(--t-farm)",       hex:"#2f6b3c" },
    bakery:  { label:"Bakeries",    single:"Bakery",         emoji:"🥖", color:"var(--t-dining)",     hex:"#5b6b8c" },
    maker:   { label:"Food makers", single:"Food maker",     emoji:"🍞", color:"var(--t-dining)",     hex:"#5b6b8c" },
    winery:  { label:"Wineries", single:"Winery",        emoji:"🍷", color:"var(--t-dining)",     hex:"#5b6b8c" },
    market:  { label:"Farmers markets", single:"Farmers market", emoji:"🧺", color:"var(--t-market)",     hex:"#a8761d" },
    education:   { label:"Agricultural education", single:"Agricultural education", emoji:"🎓", color:"var(--t-community)", hex:"#3f7f9c" },
    access:  { label:"Free food", single:"Free food",       emoji:"🥫", color:"var(--t-assistance)", hex:"#a94f28" },
    // Shops and grocers come from the Food Web's outlets (export "outlets"); the key is the outlet kind.
    apothecary:    { label:"Apothecaries", single:"Apothecary",   shop:true, emoji:"🌿", color:"var(--t-shop)", hex:"#7a4f8f" },
    farm_store:    { label:"Farm stores",  single:"Farm store",   shop:true, emoji:"🏪", color:"var(--t-shop)", hex:"#7a4f8f" },
    grocery:       { label:"Grocers",      single:"Grocer",       shop:true, emoji:"🛒", color:"var(--t-shop)", hex:"#7a4f8f" },
    garden_center: { label:"Garden centers", single:"Garden center", shop:true, emoji:"🪴", color:"var(--t-shop)", hex:"#7a4f8f" },
    other_retail:  { label:"Other shops",  single:"Shop",         shop:true, emoji:"🏪", color:"var(--t-shop)", hex:"#7a4f8f" }
  };
  var SHOPS_LABEL = "Shops & Grocers";
  // "Shops & Grocers · Apothecary" for a shop, the plain label for everything else.
  function catLabel(cat){ var g = GROUPS[cat] || GROUPS.farm; return g.shop ? SHOPS_LABEL + " · " + g.single : g.single; }
  var ROLE_LABEL = { home_base:"At the farm", farm_stand:"Farm stand", pickup:"Pickup point", csa_dropoff:"CSA pickup",
    market_site:"Market", access_site:"Free food", outlet_site:"Shop", store:"Sold here" };
  var MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

  // The on-farm ways to find a producer are sales channels; this is their order and the title shown for each.
  var ON_FARM_TITLE = { farm_stand:"Farm stand", farm_visit:"Visit the farm", u_pick:"Pick your own", tour:"Farm tours", stay:"Farm stay", volunteer:"Volunteer days" };
  var ON_FARM = Object.keys(ON_FARM_TITLE);
  function onFarmOf(raw){ return ON_FARM.filter(function(c){ return (raw.sales_channels || []).indexOf(c) !== -1; }); }
  var NAV = [ ["find-food.html","Map"], ["directory.html","Directory"], ["list-your-business.html","List Your Business"] ];

  function esc(s){
    return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }
  function url(path){ return ROOT + "/" + path; }
  function mailto(subject, body){
    return "mailto:" + CONFIG.contactEmail + "?subject=" + encodeURIComponent(subject) + (body ? "&body=" + encodeURIComponent(body) : "");
  }
  // "Suggest an update" goes to a form when one is configured, otherwise to an email.
  function suggestUrl(rec, what){
    if(CONFIG.forms.suggest) return CONFIG.forms.suggest + (CONFIG.forms.suggest.indexOf("?") === -1 ? "?" : "&") + "business=" + encodeURIComponent(rec.name);
    return mailto((what || "Listing update") + ": " + rec.name, "What should change about " + rec.name + "?\n\n");
  }

  function header(){
    var here = document.body.getAttribute("data-page");
    var links = NAV.map(function(n){
      return '<a href="'+url(n[0])+'"'+(n[0] === here ? ' aria-current="page"' : "")+'>'+n[1]+'</a>';
    }).join("");
    return '<a class="skip" href="#main">Skip to content</a>'
      + (CONFIG.draft ? '<div class="draft" role="note"><strong>Prototype for review</strong> — a proposed new Chaffee Provides, prepared for Guidestone Colorado. Not the official site yet: visit <a href="https://chaffeeprovides.org">chaffeeprovides.org</a>.</div>' : '')
      + '<header class="site-header"><div class="wrap">'
      + '<a class="brand" href="'+url("index.html")+'"><span class="name">Chaffee Provides</span></a>'
      + '<button class="menu-btn" aria-expanded="false" aria-controls="sitenav">Menu</button>'
      + '<nav class="nav" id="sitenav" aria-label="Main">'+links+'</nav>'
      + '</div></header>';
  }
  function footer(){
    return '<footer class="site-footer"><div class="wrap"><div class="cols">'
      + '<div><a class="brand" href="'+url("index.html")+'"><span class="name">Chaffee Provides</span><span class="tag">This land provides</span></a>'
      + '<p style="margin-top:14px">Connecting Chaffee County residents with the farms, ranches, markets and free-food sites that feed this valley. A project of '
      + '<a href="https://guidestonecolorado.org/" rel="noopener">Guidestone Colorado</a>.</p></div>'
      + '<div><h3 style="color:#fff;font-size:1rem">Explore</h3><ul>'
      + NAV.map(function(n){ return '<li><a href="'+url(n[0])+'">'+n[1]+'</a></li>'; }).join("")
      + '</ul></div>'
      + '<div><h3 style="color:#fff;font-size:1rem">Contact</h3><ul>'
      + '<li><a href="mailto:'+CONFIG.contactEmail+'">'+CONFIG.contactEmail+'</a></li>'
      + '<li>c/o Guidestone Colorado<br>P.O. Box 1056, Salida, CO 81201</li>'
      + '<li><a href="https://www.facebook.com/ChaffeeProvides" rel="noopener">Facebook</a></li>'
      + '</ul></div></div>'
      + '<p class="fine" id="attribution">Listings come from the <a href="https://open-food-web.github.io/colorado-open-food-web/" rel="noopener">Colorado Open Food Web</a> '
      + '(data under CC BY 4.0), which combines Guidestone Colorado\'s review, each business\'s own website and public directories. '
      + 'Funded in part by the Chaffee County Community Foundation\'s Food Access Cohort and Chaffee Common Ground.</p>'
      + '</div></footer>';
  }
  function mountChrome(){
    var h = document.getElementById("site-header"), f = document.getElementById("site-footer");
    if(h) h.outerHTML = header();
    if(f){ f.hidden = false; f.outerHTML = footer(); }
    var btn = document.querySelector(".menu-btn"), nav = document.getElementById("sitenav");
    if(btn && nav) btn.addEventListener("click", function(){
      var open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // ---- data ------------------------------------------------------------------------------------
  var cache = {};
  function load(name, bust){
    var key = bust ? name + "?bust" : name;
    if(!cache[key]){
      // no-cache: revalidate, so a visitor holding an older data file never pairs it with this script (format mismatch).
      cache[key] = fetch(url("data/"+name+".json" + (bust ? "?v=" + Date.now() : "")), { cache:"no-cache" }).then(function(r){
        if(!r.ok) throw new Error(name+".json: HTTP "+r.status);
        return r.json();
      });
    }
    return cache[key];
  }
  // Right after a deploy a CDN can briefly serve a new script beside the previous data file: if the format is not ours, ask once more past every cache.
  function loadData(){
    return load("chaffee-provides").then(function(d){
      return d && d.export && d.export.format_version === CONFIG.supportedFormat ? d : load("chaffee-provides", true);
    });
  }

  function placeTitle(l){
    return l.name || l.address || l.city || "Location";
  }
  function catOf(raw, group){
    if(group === "outlet") return GROUPS[raw.kind] && GROUPS[raw.kind].shop ? raw.kind : "other_retail";
    return group === "farm" ? (GROUPS[raw.producer_type] ? raw.producer_type : "farm") : group;
  }
  function makeRec(raw, group, photos, channelLabels, productLabels){
    var cat = catOf(raw, group), places = [];
    var locs = group === "farm" ? raw.locations : [raw.location];
    locs.forEach(function(l){
      if(!l) return;
      var role = group === "farm" ? l.role : (group === "market" ? "market_site" : (group === "outlet" ? "outlet_site" : "access_site"));
      places.push({ id:raw.id + ":" + l.id, rec:null, loc:l, role:role, kind:cat, pickup:(role === "pickup" || role === "csa_dropoff"),
        market:(role === "pickup" && /market/i.test(l.name || "")),   // a stand at a farmers market, not a pickup point
        title:placeTitle(l), hours:l.hours_text || (group === "farm" ? "" : raw.hours_text) || "", days:l.days || [],
        pin:!!l.pin && l.lat != null,
        mapPin:!!l.pin && l.lat != null && l.main_map !== false,   // the main map; a few pins stay on the producer page only (scope.json off_main_map_home_slugs)
        unconfirmed:l.pin_basis === "unconfirmed", lat:l.lat, lng:l.lon });
    });
    // A farm with no stated way to visit and no pickup at the farm is not somewhere to find them: keep the town, drop the place.
    var homeCity = ((places.filter(function(p){ return p.role === "home_base"; })[0] || { loc:{} }).loc.city || "");
    if(group === "farm" && raw.farm_pickup === false && !onFarmOf(raw).length)
      places = places.filter(function(p){ return p.role !== "home_base"; });
    var towns = [];
    places.forEach(function(p){ if(p.pin && p.loc.city && towns.indexOf(p.loc.city) === -1) towns.push(p.loc.city); });
    if(!towns.length) places.forEach(function(p){ if(p.loc.city && towns.indexOf(p.loc.city) === -1) towns.push(p.loc.city); });
    if(!towns.length && homeCity) towns.push(homeCity);
    var channels = (raw.sales_channels || []);
    var groups = raw.product_groups || [];
    var rec = { id:raw.id, slug:raw.slug, name:raw.name, group:group, cat:cat, raw:raw, productGroups:groups,
      productText:groups.map(function(g){ return productLabels[g] || g; }),
      onFarm:(group === "farm" ? onFarmOf(raw) : []),   // the on-farm ways to find them, in display order
      details:raw.channel_details || {},                // text for a channel: its hours, a booking link
      canVisit:(group === "farm" ? onFarmOf(raw).length > 0 : true),
      farmPickup:(raw.farm_pickup == null ? null : raw.farm_pickup), visitNote:raw.visit_note || "", places:places, towns:towns,
      town:towns[0] || "", channels:channels, channelText:channels.map(function(c){ return channelLabels[c] || c; }),
      homeTown:homeCity,
      photo:photos[raw.slug] || null,
      hours:raw.hours_text || "", products:(raw.products || []).join(", ") };
    places.forEach(function(p){ p.rec = rec; });
    rec.baseSearch = [raw.name, towns.join(" "), rec.products, rec.productText.join(" "), GROUPS[cat].label].join(" ").toLowerCase();
    places.forEach(function(p){ p.search = [p.title, p.loc.address].join(" ").toLowerCase(); });
    rec.search = rec.baseSearch + " " + places.map(function(p){ return p.search; }).join(" ");
    return rec;
  }
  // The whole site runs on this model: every producer, market and free-food site, each with its places.
  function loadModel(){
    if(!cache.model){
      cache.model = Promise.all([loadData(), load("photos").catch(function(){ return { photos:{} }; }), load("descriptions").catch(function(){ return { descriptions:{} }; })]).then(function(r){
        var d = r[0], photos = (r[1] && r[1].photos) || {}, descs = (r[2] && r[2].descriptions) || {};
        if(d.export.format_version !== CONFIG.supportedFormat)
          throw new Error("this site understands export format " + CONFIG.supportedFormat + ", but the data is format " + d.export.format_version);
        var labels = d.vocab.sales_channels, recs = [];
        var plabels = d.vocab.product_groups || {};
        d.producers.forEach(function(x){ recs.push(makeRec(x, "farm", photos, labels, plabels)); });
        d.markets.forEach(function(x){ recs.push(makeRec(x, "market", photos, labels, plabels)); });
        d.access_points.forEach(function(x){ recs.push(makeRec(x, "access", photos, labels, plabels)); });
        (d.outlets || []).forEach(function(x){ recs.push(makeRec(x, "outlet", photos, labels, plabels)); });   // shops and grocers; absent in older exports
        recs.forEach(function(x){ x.description = descs[x.slug] || descs[x.slug.replace(/-outlet$/, "")] || ""; });   // text each business submitted to the old site (data/descriptions.json)
        return { meta:d.export, vocab:d.vocab, recs:recs, bySlug:recs.reduce(function(o, x){ o[x.slug] = x; return o; }, {}) };
      });
    }
    return cache.model;
  }

  function thisMonth(){ return MONTHS[new Date().getMonth()]; }
  function typeStyle(k){ return GROUPS[k] || GROUPS.farm; }
  // off = [dx, dy] pixel nudge for pins that share one spot (see fanOut). unconfirmed = lighter pin.
  function pinIcon(kind, off, unconfirmed, pickup, market){
    var st = typeStyle(kind), dx = off ? off[0] : 0, dy = off ? off[1] : 0;
    return L.divIcon({ className:"", iconSize:[28,28], iconAnchor:[14-dx,28-dy], popupAnchor:[dx,dy-26],
      html:'<div class="pin'+(unconfirmed ? " unconfirmed" : "")+'" style="background:'+st.hex+'"><span>'+(market ? typeStyle("market").emoji : (pickup ? "📍" : st.emoji))+'</span></div>' });
  }
  // Basemap: OpenStreetMap's standard map. ?basemap=streets (Esri) is there to compare.
  var BASEMAPS = {
    streets: { url:"https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      attribution:'Tiles &copy; <a href="https://www.esri.com/">Esri</a>, HERE, Garmin, USGS, &copy; OpenStreetMap', maxZoom:19 },
    osm: { url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom:19 }
  };
  function basemap(map){
    if (map.attributionControl) map.attributionControl.setPrefix(false);
    var b = BASEMAPS[new URLSearchParams(location.search).get("basemap")] || BASEMAPS.osm;
    return L.tileLayer(b.url, { maxZoom:b.maxZoom, attribution:b.attribution }).addTo(map);
  }
  // Places within ~30 m of each other (two pins at one address) would stack and hide each other;
  // give each a pixel offset in a small ring. list = [{id, lat, lng}]. Returns id -> [dx, dy].
  function fanOut(list){
    var groups = [], out = {}, NEAR = 30;
    list.forEach(function(p){
      var g = null;
      for(var j = 0; j < groups.length && !g; j++){
        var a = groups[j][0], dy = (p.lat - a.lat) * 111320, dx = (p.lng - a.lng) * 111320 * Math.cos(a.lat * Math.PI / 180);
        if(dx*dx + dy*dy <= NEAR*NEAR) g = groups[j];
      }
      if(g) g.push(p); else groups.push([p]);
    });
    groups.forEach(function(g){
      if(g.length < 2) return;
      g.forEach(function(p, i){
        var a = 2*Math.PI*i/g.length - Math.PI/2, r = 13 + 2*g.length;
        out[p.id] = [Math.round(r*Math.cos(a)), Math.round(r*Math.sin(a))];
      });
    });
    return out;
  }
  // Chaffee County boundary (US Census TIGERweb, GEOID 08015, simplified): draws the county line and softly dims the rest.
  function countyOutline(map){
    return load("chaffee-county").then(function(gj){
      var ring = gj.features[0].geometry.coordinates[0].map(function(c){ return [c[1], c[0]]; });
      if(!map.getPane("county")){ map.createPane("county"); map.getPane("county").style.zIndex = 350; }
      var world = [[-89.9,-179.9],[-89.9,179.9],[89.9,179.9],[89.9,-179.9]];
      L.polygon([world, ring], { pane:"county", interactive:false, stroke:false, fillColor:"#1f2a1f", fillOpacity:.1 }).addTo(map);
      return L.polygon(ring, { pane:"county", interactive:false, fill:false, color:"#2f5d3a", weight:2.5, opacity:.9, dashArray:"6 5" }).addTo(map);
    }).catch(function(){ return null; });
  }
  function fmtDate(iso){
    if(!iso) return "";
    return new Date(iso + "T12:00:00").toLocaleDateString("en-US", { year:"numeric", month:"long", day:"numeric" });
  }
  function directions(p){
    if(p.lat != null) return "https://www.google.com/maps/dir/?api=1&destination="+p.lat+","+p.lng;
    return "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent([p.title, p.loc && p.loc.city, "CO"].filter(Boolean).join(", "));
  }
  function recUrl(rec){ return url("provider.html?slug="+encodeURIComponent(rec.slug)); }
  function safeLink(u, label){
    if(!/^https?:\/\//i.test(u || "")) return esc(label || u || "");
    return '<a href="'+esc(u)+'" target="_blank" rel="noopener">'+esc(label || u.replace(/^https?:\/\/(www\.)?/,"").replace(/\/$/,"").slice(0,48))+'</a>';
  }
  // Full photo on a listing page; the type icon on cards (thumb true), never a thumbnail.
  function photoHtml(rec, cls, thumb){
    if(!rec.photo || thumb) return '<div class="'+cls+' ph" aria-hidden="true"><span>'+typeStyle(rec.group === "outlet" ? rec.cat : rec.group).emoji+'</span></div>';
    return '<img class="'+cls+'" src="'+url(rec.photo.file)+'" alt="'+esc(rec.photo.alt)+'" loading="lazy" width="'+rec.photo.width+'" height="'+rec.photo.height+'">';
  }

  // "Visit the farm" for a farm, "Visit the shop" for an apothecary or store, and so on, by what kind of business it is.
  var VISIT_WORD = { bakery:"bakery", winery:"winery", apothecary:"shop", shop:"shop", store:"shop", grocer:"shop", market:"market" };
  function visitWord(r){ return VISIT_WORD[r && r.raw && (r.raw.producer_type || r.raw.kind)] || "farm"; }
  function placeLabel(p){ return p.market ? "Sells at the farmers market" : (p.pickup ? "Pickup point" : (p.role === "home_base" && p.rec ? "At the " + visitWord(p.rec) : (ROLE_LABEL[p.role] || ""))); }

  // The list a visitor was last browsing (directory or map results), so a listing page can step to the next one.
  var browse = {
    save: function(slugs){ try{ sessionStorage.setItem("cp-browse", JSON.stringify(slugs)); }catch(e){} },
    get: function(){ try{ return JSON.parse(sessionStorage.getItem("cp-browse") || "null"); }catch(e){ return null; } }
  };

  // ---- errors visitors hit ----------------------------------------------------------------------
  // Sent to Google Analytics as an "exception" event (description, page), so an alert there can email us.
  // Only the error message and the page address are sent: nothing the visitor typed.
  function report(what, err, fatal){
    try{
      var msg = (err && (err.message || err.reason)) || String(err || "");
      if(window.gtag) window.gtag("event", "exception", { description:(what + ": " + msg).slice(0, 150), fatal:!!fatal, page_location:location.href.split("#")[0] });
    }catch(e){}
  }
  var reported = 0;
  window.addEventListener("error", function(e){
    if(++reported > 5) return;   // one broken page should not send a flood
    var t = e.target, src = t && t !== window && (t.src || t.href);
    if(src){ if(!/googletagmanager|google-analytics|tile\.openstreetmap|arcgisonline/.test(src)) report("did not load", src); return; }   // a script, style or image
    if(e.filename && e.filename.indexOf(location.origin) !== 0 && !/cdnjs/.test(e.filename)) return;   // someone else's script (an extension)
    report("script error", (e.message || "") + " (" + String(e.filename || "").split("/").pop() + ":" + e.lineno + ")");
  }, true);
  window.addEventListener("unhandledrejection", function(e){ if(++reported <= 5) report("unhandled", e.reason); });

  window.CP = { report:report, ON_FARM_TITLE:ON_FARM_TITLE, visitWord:visitWord, browse:browse, placeLabel:placeLabel, esc:esc, url:url, load:load, loadModel:loadModel, CONFIG:CONFIG, GROUPS:GROUPS, catLabel:catLabel, ROLE_LABEL:ROLE_LABEL, MONTHS:MONTHS,
    fanOut:fanOut, thisMonth:thisMonth, typeStyle:typeStyle, pinIcon:pinIcon, basemap:basemap, countyOutline:countyOutline,
    fmtDate:fmtDate, directions:directions, recUrl:recUrl, safeLink:safeLink, photoHtml:photoHtml, mailto:mailto, suggestUrl:suggestUrl };

  // Real height of the banner + header, so full-height layouts (the map) fit the screen exactly.
  function measureChrome(){
    var h = 0;
    [".draft", ".site-header"].forEach(function(sel){
      var el = document.querySelector(sel);
      if(el) h += el.getBoundingClientRect().height;
    });
    if(h) document.documentElement.style.setProperty("--chrome", Math.round(h) + "px");
  }
  function start(){ mountChrome(); measureChrome(); window.addEventListener("resize", measureChrome); }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
