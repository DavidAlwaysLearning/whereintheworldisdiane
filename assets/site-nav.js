/* Phones: music store links open in the same tab, so the app launches without leaving a blank tab behind.
   Computers keep opening them in a new window. Runs on its own, before the menu code, and also catches
   links the menu adds later (checked again at tap time). */
(function () {
  var stores = ["open.spotify.com", "music.apple.com", "music.youtube.com", "soundcloud.com", "music.amazon.com"];
  var redirects = ["/spotify/", "/apple/", "/youtube-music/"];
  /* David's YouTube channel (not single videos): opens the app on phones like the stores. */
  var channels = ["/channel/ucdqz1e9ur4phyneylnmjdg", "/@melodicsubtlety", "/@relaxinginstrumentalvideos"];

  function isChannel(url) {
    var host = url.hostname.toLowerCase().replace(/^(www|m)\./, "");
    if (host !== "youtube.com") return false;
    var path = url.pathname.toLowerCase().replace(/_/g, "").replace(/\/+$/, "");
    for (var i = 0; i < channels.length; i++) {
      if (path === channels[i] || path.indexOf(channels[i] + "/") === 0) return true;
    }
    return false;
  }

  function isPhone() {
    var ua = navigator.userAgent || "";
    if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
    if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true; /* iPadOS */
    return !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  }

  function isMusicLink(a) {
    var raw = a.getAttribute("href");
    if (!raw) return false;
    var url;
    try { url = new URL(raw, location.href); } catch (err) { return false; }
    var host = url.hostname.toLowerCase();
    if (stores.indexOf(host) !== -1) return true;
    if (isChannel(url)) return true;
    if (url.origin !== location.origin) return false;
    var path = url.pathname.replace(/index\.html$/, "");
    if (path.charAt(path.length - 1) !== "/") path += "/";
    return redirects.indexOf(path) !== -1;
  }

  function sameTab(a) {
    if (a.getAttribute("target") === "_blank" && isMusicLink(a)) a.removeAttribute("target");
  }

  function sweep() {
    if (!isPhone()) return;
    var links = document.querySelectorAll("a[target=_blank]");
    for (var i = 0; i < links.length; i++) sameTab(links[i]);
  }

  /* Tap time, capture phase: runs before the browser follows the link and leaves other click handlers alone. */
  document.addEventListener("click", function (event) {
    if (!isPhone()) return;
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (a) sameTab(a);
  }, true);

  /* After the menu code below has built its links (and on sites where it re-adds new-window targets). */
  setTimeout(sweep, 0);
  window.addEventListener("load", sweep);

  /* YouTube channel taps: Meta Pixel "YouTubeTap" (where the pixel is installed) and GoatCounter event "youtube". */
  document.addEventListener("click", function (event) {
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    if (!isChannel(url)) return;
    try { if (typeof window.fbq === "function") window.fbq("trackCustom", "YouTubeTap"); } catch (err) {}
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({ path: "youtube", title: "youtube", event: true });
      }
    } catch (err) {}
  }, true);

  /* Spotify, Apple Music, and Amazon Music taps. Capture phase, click and middle-click
     (auxclick, button 1). Never calls preventDefault, so the store still opens.
     Event names: spotify-<slug>, apple-<slug>, amazon-<slug>. Referrer is this page's path,
     matching score-download counts. YouTube channel taps and PDF downloads stay on their
     own handlers and are not counted here. */
  function kebabSlug(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function cleanStoreLabel(value) {
    var text = String(value || "").replace(/\s+/g, " ").trim();
    text = text.replace(/^listen\s+(to|on)\s+/i, "");
    text = text.replace(/\s+on\s+(spotify|apple music|amazon music)$/i, "");
    if (/^(spotify|apple music|amazon music|apple|amazon)$/i.test(text)) return "";
    return text;
  }

  function trackNameInList(a) {
    var li = a.closest ? a.closest("li") : null;
    if (!li) return "";
    var list = li.parentNode;
    var named = li.querySelector(".track-name");
    var inTrackList = !!(named ||
      (list && list.classList && (list.classList.contains("tracks") || list.classList.contains("track-list"))));
    if (!inTrackList) return "";
    var source = named || li.querySelector("h3, .title, .t");
    if (!source) return "";
    var clone = source.cloneNode(true);
    var extras = clone.querySelectorAll(".track-links, .listen, a");
    for (var i = 0; i < extras.length; i++) {
      if (extras[i].parentNode) extras[i].parentNode.removeChild(extras[i]);
    }
    return String(clone.textContent || "").replace(/\s+/g, " ").trim();
  }

  function albumName() {
    var heading = document.querySelector("h1");
    var text = heading ? String(heading.textContent || "").replace(/\s+/g, " ").trim() : "";
    if (text) return text;
    var title = String(document.title || "").split("|")[0].replace(/\s+/g, " ").trim();
    return title;
  }

  function applePathSlug(url) {
    var parts = url.pathname.split("/").filter(Boolean);
    /* /us/album/where-in-the-world-is-diane/505482468 or /us/artist/david-rivera/1325691064 */
    if (parts.length >= 3 && (parts[1] === "album" || parts[1] === "artist" || parts[1] === "song")) {
      return parts[2];
    }
    return "";
  }

  function storeSlug(a, url, host) {
    var fromTrack = trackNameInList(a);
    if (fromTrack) return kebabSlug(fromTrack);

    var fromAria = cleanStoreLabel(a.getAttribute("aria-label"));
    if (fromAria) return kebabSlug(fromAria);

    var path = url.pathname.toLowerCase();
    var isArtist = /\/artists?\//.test(path);
    if (isArtist) return "artist";

    var fromText = cleanStoreLabel(a.textContent);
    if (!fromText) {
      var img = a.querySelector("img[alt]");
      if (img) fromText = cleanStoreLabel(img.getAttribute("alt"));
    }
    if (fromText) return kebabSlug(fromText);

    if (host === "music.apple.com") {
      var appleSlug = applePathSlug(url);
      if (appleSlug && appleSlug !== "artist") return kebabSlug(appleSlug);
    }

    var album = albumName();
    if (album) return kebabSlug(album);
    return "artist";
  }

  function countStoreTap(event) {
    if (event.type === "click" && event.button !== 0) return;
    if (event.type === "auxclick" && event.button !== 1) return;
    var a = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute("href"), location.href); } catch (err) { return; }
    var host = url.hostname.toLowerCase();
    var prefix = host === "open.spotify.com" ? "spotify" :
      host === "music.apple.com" ? "apple" :
      host === "music.amazon.com" ? "amazon" : "";
    if (!prefix) return;
    var slug = storeSlug(a, url, host);
    if (!slug) return;
    var name = prefix + "-" + slug;
    try {
      if (window.goatcounter && typeof window.goatcounter.count === "function") {
        window.goatcounter.count({
          path: name,
          title: name,
          referrer: window.location.pathname,
          event: true
        });
      }
    } catch (err) {}
  }

  document.addEventListener("click", countStoreTap, true);
  document.addEventListener("auxclick", countStoreTap, true);
})();

/* Site menu. Same destinations on every page: About, Scores, Subscribe, then the eight albums.
   About, Scores, and Subscribe are the shared pages and open in a new tab.
   Albums are newest first. This album is a muted "You're here" row. The others open in a new tab. */
(function () {
  var pages = [
    { href: "https://lackadaisicalperfection.com/about/", label: "About", blank: true },
    { href: "https://lackadaisicalperfection.com/scores/", label: "Scores", blank: true },
    { href: "https://lackadaisicalperfection.com/subscribe/", label: "Subscribe", blank: true }
  ];

  var albums = [
    { href: "https://lackadaisicalperfection.com/", host: "lackadaisicalperfection.com", title: "Lackadaisical Perfection", file: "lackadaisical-perfection" },
    { href: "https://pianoreveries.com/", host: "pianoreveries.com", title: "Piano Reveries and Phantasies", file: "piano-reveries" },
    { href: "https://smittenwiththemuses.com/", host: "smittenwiththemuses.com", title: "Smitten with the Muses", file: "smitten-with-the-muses" },
    { href: "https://whereintheworldisdiane.com/", host: "whereintheworldisdiane.com", title: "Where In The World Is Diane", file: "where-in-the-world-is-diane" },
    { href: "https://cleancalmpiano.com/", host: "cleancalmpiano.com", title: "Clean Calm Piano", file: "clean-calm-piano" },
    { href: "https://tantalizingproof.com/", host: "tantalizingproof.com", title: "Tantalizing Proof", file: "tantalizing-proof" },
    { href: "https://pianoincolors.com/", host: "pianoincolors.com", title: "Piano In Colors", file: "piano-in-colors" },
    { href: "https://melodicsubtlety.com/", host: "melodicsubtlety.com", title: "Melodic Subtlety", file: "melodic-subtlety" }
  ];

  function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  document.querySelectorAll('a[href*="music.apple.com"], a[href*="open.spotify.com"], a[href*="music.amazon.com"]').forEach(function (link) {
    link.target = "_blank";
    if (!link.rel || link.rel.indexOf("noopener") === -1) {
      link.rel = link.rel ? link.rel + " noopener" : "noopener";
    }
  });

  var button = document.createElement("button");
  button.type = "button";
  button.className = "nav-toggle";
  button.setAttribute("aria-label", "Open menu");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "site-menu");

  var img = document.createElement("img");
  img.src = "/assets/david-with-lp.jpg";
  img.srcset = "/assets/david-with-lp.jpg 1x, /assets/david-with-lp@2x.jpg 2x";
  img.width = 160;
  img.height = 160;
  img.alt = "";
  img.decoding = "async";
  button.appendChild(img);

  var list = document.createElement("ul");
  list.setAttribute("role", "list");
  pages.forEach(function (page) {
    var item = document.createElement("li");
    var link = document.createElement("a");
    link.href = page.href;
    link.textContent = page.label;
    if (page.blank) {
      link.target = "_blank";
      link.rel = "noopener";
    }
    item.appendChild(link);
    list.appendChild(item);
  });

  var menu = document.createElement("nav");
  menu.id = "site-menu";
  menu.className = "site-menu";
  menu.setAttribute("aria-label", "Pages");
  menu.hidden = true;
  if ("inert" in menu) menu.inert = true;
  menu.appendChild(list);

  var seenHost = (location.hostname || "").toLowerCase().replace(/^www\./, "");
  var knownHost = albums.some(function (album) { return album.host === seenHost; });
  var albumHost = knownHost ? seenHost : "whereintheworldisdiane.com";

  var albumSection = document.createElement("section");
  albumSection.className = "album-section";
  albumSection.setAttribute("aria-labelledby", "album-menu-label");

  var albumLabel = document.createElement("p");
  albumLabel.id = "album-menu-label";
  albumLabel.className = "menu-label";
  albumLabel.textContent = "Albums";
  albumSection.appendChild(albumLabel);

  var albumList = document.createElement("ul");
  albumList.className = "album-list";
  albumList.setAttribute("role", "list");

  albums.forEach(function (album) {
    var item = document.createElement("li");
    var thumb = document.createElement("img");
    thumb.src = "/assets/albums/" + album.file + ".jpg";
    thumb.srcset = "/assets/albums/" + album.file + ".jpg 1x, /assets/albums/" + album.file + "@2x.jpg 2x";
    thumb.width = 48;
    thumb.height = 48;
    thumb.alt = album.title.split(" \u2013 ")[0].split(" – ")[0] + " album cover";
    thumb.decoding = "async";

    var title = document.createElement("span");
    title.className = "album-title";
    title.textContent = album.title;

    var text = document.createElement("span");
    text.className = "album-text";
    text.appendChild(title);

    var row;
    if (album.host === albumHost) {
      row = document.createElement("div");
      row.className = "album-here";
      row.setAttribute("aria-current", "page");
      var note = document.createElement("span");
      note.className = "here-label";
      note.textContent = "You're here";
      text.appendChild(note);
    } else {
      row = document.createElement("a");
      row.href = album.href;
      row.target = "_blank";
      row.rel = "noopener";
    }
    row.appendChild(thumb);
    row.appendChild(text);
    item.appendChild(row);
    albumList.appendChild(item);
  });

  albumSection.appendChild(albumList);
  menu.appendChild(albumSection);

  document.body.appendChild(button);
  document.body.appendChild(menu);

  var generation = 0;
  var open = false;

  function setOpenState(next) {
    open = next;
    button.setAttribute("aria-expanded", next ? "true" : "false");
    button.setAttribute("aria-label", next ? "Close menu" : "Open menu");
  }

  function finishClose(gen) {
    if (gen !== generation || open) return;
    menu.hidden = true;
    if ("inert" in menu) menu.inert = true;
  }

  function openMenu() {
    generation += 1;
    menu.hidden = false;
    if ("inert" in menu) menu.inert = false;
    if (reducedMotion()) {
      menu.classList.add("is-open");
    } else {
      menu.classList.remove("is-open");
      void menu.offsetWidth;
      menu.classList.add("is-open");
    }
    setOpenState(true);
  }

  function closeMenu(restoreFocus) {
    var gen = generation += 1;
    setOpenState(false);
    menu.classList.remove("is-open");
    if ("inert" in menu) menu.inert = true;
    if (reducedMotion()) {
      finishClose(gen);
    } else {
      var timer = setTimeout(function () { finishClose(gen); }, 400);
      menu.addEventListener("transitionend", function onEnd(event) {
        if (event.target !== menu || event.propertyName !== "opacity") return;
        menu.removeEventListener("transitionend", onEnd);
        clearTimeout(timer);
        finishClose(gen);
      });
    }
    if (restoreFocus) button.focus();
  }

  button.addEventListener("click", function (event) {
    event.stopPropagation();
    if (open) closeMenu(false);
    else openMenu();
  });

  document.addEventListener("click", function (event) {
    if (!open) return;
    if (menu.contains(event.target)) return;
    closeMenu(false);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !open) return;
    event.preventDefault();
    closeMenu(true);
  });
})();
