"use strict";

function savedIds() { try { return new Set(JSON.parse(localStorage.getItem("saved-" + auth.currentUser.uid)) ?? []); } catch (e) { return new Set(); } }

function market(gigs) {
  $("sell").reset(); delete $("sell").dataset.edit;
  $("sell").dataset.kind = gigs ? "gig" : "item";
  $("what").placeholder = gigs ? "What job do you need done?" : "What are you selling?";
  $("price").placeholder = (gigs ? "Pay" : "Price") + ", e.g. ₦5,000";
  $("photo").hidden = $("phint").hidden = $("thumbs").hidden = gigs;
  $("desc").placeholder = gigs ? "Description: what needs doing, when, and where" : "Description: condition, size, details";
  $("sellclose").onclick = () => { $("sell").reset(); delete $("sell").dataset.edit; $("sell").querySelector("button").textContent = "Post"; $("sell").hidden = true; };
  $("find").hidden = false; $("find").value = ""; $("find").placeholder = gigs ? "Search jobs or city" : "Search items or city";
  let region = "", order = "Newest", shelf = "All", cat = "All", latest, saved = savedIds();
  const cats = gigs ? ["Home services", "Tech", "Events", "Other"] : ["Fashion", "Phones & tech", "Home", "Food", "Services", "Other"];
  $("cat").replaceChildren(...cats.map(c => new Option(c)));
  list.className = gigs ? "store" : "shop";
  const featured = d => (d.data().featuredUntil?.toMillis?.() ?? 0) > Date.now();
  const draw = () => {
    list.replaceChildren();
    if (gigs) { const t = el("div", "ptitle", ""); el("h2", "", "Gigs", t); el("p", "", "Find or offer services", t); }
    const tabs = el("div", "tabs", "");
    for (const c of ["All", "Saved", "Mine"]) el("button", c === shelf ? "on" : "", c === "All" ? "Browse" : c, tabs).onclick = () => { shelf = c; draw(); };
    if (gigs) {
      const n = freshRequests(latest.docs);
      el("button", "", "Requests", tabs).onclick = () => home("Requests");
      if (n) el("span", "new", String(n), tabs.lastChild);
    }
    const tiles = el("div", "tiles", "");
    for (const c of ["All", ...cats]) {
      const tile = el("button", c === cat ? "on" : "", "", tiles);
      el("span", "", "", tile).innerHTML = glyph(c === "All" ? (gigs ? "gigs" : "cart") : c); el("small", "", c, tile);
      tile.onclick = () => { cat = c; draw(); };
    }
    if (!gigs && shelf === "All") {
      const promo = el("div", "promo", "");
      el("h2", "", "Sell on Oya", promo); el("p", "", "Reach buyers and get enquiries in chat", promo);
      el("button", "", "Start Selling →", promo).onclick = () => $("sell").hidden = false;
    }
    const seen = !gigs && shelf === "All" ? recentList() : [];
    if (seen.length) {
      el("b", "rtitle", "Recently viewed");
      const strip = el("div", "recent", "");
      seen.forEach(x => {
        const tile = el("button", "", "", strip);
        if (x.photo?.startsWith("data:image/")) el("img", "", "", tile).src = x.photo;
        el("span", "", x.what, tile); el("b", "", x.price, tile);
        const forget = () => { tile.remove(); try { localStorage.setItem("recent-" + auth.currentUser.uid, JSON.stringify(recentList().filter(y => y.id !== x.id))); } catch (e) {} };
        getDoc(doc(db, "listings", x.id)).then(p => p.exists() ? tile.onclick = () => detail(p) : forget()).catch(() => {});
      });
    }
    el("button", "act", gigs ? "+ Post a job" : "+ Sell").onclick = () => $("sell").hidden = !$("sell").hidden;
    const posts = latest.docs.filter(d => {
      const m = d.data();
      return (m.kind ?? "item") === (gigs ? "gig" : "item") && !blocked.has(m.seller) && (!region || m.state === region)
        && (cat === "All" || (m.cat ?? "Other") === cat) && (shelf !== "Saved" || saved.has(d.id)) && (shelf !== "Mine" || m.seller === auth.currentUser.uid);
    }).sort((a, b) => (a.data().status === "sold") - (b.data().status === "sold") || featured(b) - featured(a));
    if (order !== "Newest") posts.sort((x, y) => (order === "Price: low" ? 1 : -1) * (amount(x) - amount(y)));
    const tools = el("div", "tools", "");
    el("b", "", `${posts.length} ${gigs ? "jobs" : "results"}`, tools);
    const place = el("select", "", "", tools);
    place.setAttribute("aria-label", "State");
    place.append(new Option("All states", ""), ...states.map(x => new Option(x)));
    place.value = region; place.onchange = () => { region = place.value; draw(); };
    const sort = el("select", "", "", tools);
    sort.setAttribute("aria-label", "Sort");
    sort.append(...["Newest", "Price: low", "Price: high"].map(x => new Option(x)));
    sort.value = order; sort.onchange = () => { order = sort.value; draw(); };
    if (!posts.length) empty(gigs ? "💼" : "🛍️", shelf === "Saved" ? "Tap ♡ on a post to save it here." : shelf === "Mine" ? "You haven't posted anything yet." : "Nothing here yet. Be the first to post.");
    posts.forEach(d => {
      const m = d.data(), box = el("div", gigs ? "item card gig" : "item card", "");
      if (!gigs) {
        const media = el("div", "media", "", box); media.innerHTML = glyph(m.cat);
        if (m.photo?.startsWith("data:image/")) { media.textContent = ""; el("img", "", "", media).src = m.photo; }
      }
      const info = el("div", "cardinfo", "", box);
      if (featured(d)) el("span", "tag", "Featured", info);
      if (m.status && m.status !== "available") el("span", "tag state-" + m.status, statusName(m.status, gigs), info);
      el("div", "title", m.what, info); el("div", "price", m.price, info);
      el("div", "meta", m.where, info); el("div", "meta", `${m.name} · ${ago(m)}`, info);
      if (gigs) el("span", "pill", m.cat ?? "Other", info);
      el("button", "heart", saved.has(d.id) ? "♥" : "♡", box).onclick = e => {
        e.stopPropagation();
        saved.has(d.id) ? saved.delete(d.id) : saved.add(d.id);
        try { localStorage.setItem("saved-" + auth.currentUser.uid, JSON.stringify([...saved])); } catch (x) {}
        draw();
      };
      box.tabIndex = 0; box.onclick = () => detail(d);
    });
    if (latest.size >= size) el("button", "chip", "Load more").onclick = () => { size += 20; listen(); };
    search();
  };
  let size = 20, unsub;
  const listen = () => { unsub?.(); unsub = onSnapshot(query(collection(db, "listings"), orderBy("at", "desc"), limit(size)), snap => { latest = snap; draw(); }, fail); };
  stops.push(() => unsub?.());
  listen();
}

function search() {
  const term = $("find").value.toLowerCase();
  list.querySelectorAll(".row, .item").forEach(r => r.hidden = !r.textContent.toLowerCase().includes(term));
}

async function shrink(file, max = 700, quality = 0.7) {
  let img;
  try { img = await createImageBitmap(file); }
  catch (e) {
    img = new Image(); img.src = URL.createObjectURL(file);
    try { await img.decode(); } catch (x) { throw new Error("This photo format is not supported. Take a screenshot of it and post that."); }
  }
  const c = document.createElement("canvas");
  let size = Math.min(max, Math.max(img.width, img.height)), out;
  do {
    const k = size / Math.max(img.width, img.height);
    c.width = img.width * k; c.height = img.height * k;
    const g = c.getContext("2d");
    g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    out = c.toDataURL("image/jpeg", quality);
    size *= 0.8;
  } while (out.length > 900000);
  return out;
}

async function removeListing(ref) { await wipe(collection(ref, "photos")); await wipe(collection(ref, "offers")); await deleteDoc(ref); }

async function stars(box, uid) {
  const row = el("button", "rep", "", box);
  row.type = "button";
  try {
    const all = (await getDocs(collection(db, "users", uid, "reviews"))).docs.map(d => d.data());
    const avg = all.length ? all.reduce((n, r) => n + r.stars, 0) / all.length : 0;
    const starLine = n => "★".repeat(n) + "☆".repeat(5 - n);
    el("span", "rep-score", all.length ? avg.toFixed(1) : "–", row);
    const info = el("span", "rep-info", "", row);
    el("span", "rep-stars", starLine(Math.round(avg)), info);
    el("small", "", all.length ? `${all.length} review${all.length > 1 ? "s" : ""} from completed deals` : "No deal reviews yet", info);
    el("span", "rep-go", all.length ? "›" : "", row);
    row.onclick = () => {
      if (!all.length) return;
      const sheet = el("div", "sheet revs", "", document.body);
      el("h2", "", "Reviews", sheet);
      el("div", "rep-score", `${avg.toFixed(1)} ★`, sheet);
      el("p", "meta", "Only people who completed a deal can review.", sheet);
      all.forEach(r => {
        const card = el("div", "about", "", sheet);
        el("span", "rep-stars", starLine(r.stars), card);
        el("b", "", r.name, card); el("div", "", r.text, card);
      });
      el("button", "", "Back", sheet).onclick = () => sheet.remove();
    };
  } catch (e) { row.remove(); }
}

function ago(m) {
  const s = Math.max(0, (Date.now() - (m.at?.toMillis() ?? Date.now())) / 1000);
  return s < 60 ? "just now" : s < 3600 ? Math.floor(s / 60) + "m ago" : s < 86400 ? Math.floor(s / 3600) + "h ago" : Math.floor(s / 86400) + "d ago";
}

function amount(d) {
  const text = String(d.data().price).replace(/,/g, ""), found = text.match(/([\d.]+)\s*(k|m)?/i);
  return found ? found[1] * ({k: 1e3, m: 1e6}[found[2]?.toLowerCase()] ?? 1) : 0;
}

function empty(icon, text) { const box = el("div", "empty", ""); el("span", "", "", box).innerHTML = glyph(icon); el("p", "", text, box); }

function recentList() { try { return JSON.parse(localStorage.getItem("recent-" + auth.currentUser.uid)) ?? []; } catch (e) { return []; } }
function detail(d) {
  const seenItem = d.data();
  if (seenItem.kind !== "request" && seenItem.kind !== "gig") {
    const keep = [{id: d.id, what: seenItem.what, price: seenItem.price, photo: seenItem.photo}, ...recentList().filter(x => x.id !== d.id)].slice(0, 6);
    try { localStorage.setItem("recent-" + auth.currentUser.uid, JSON.stringify(keep)); } catch (e) {}
  }
  if (d.data().kind === "request") return requestDetail(d);
  const m = d.data(), box = $("detail"), mine = m.seller === auth.currentUser.uid, gig = m.kind === "gig";
  const button = (label, run) => el("button", "", label, box).onclick = run;
  box.replaceChildren(); box.dataset.id = d.id;
  const gallery = el("div", "gallery", "", box);
  if (m.photo?.startsWith("data:image/")) el("img", "", "", gallery).src = m.photo;
  if (m.count) getDocs(collection(db, "listings", d.id, "photos")).then(snap => {
    if (box.dataset.id !== d.id || snap.empty) return;
    gallery.replaceChildren();
    snap.docs.forEach(p => { if (p.data().data?.startsWith("data:image/")) el("img", "", "", gallery).src = p.data().data; });
  }).catch(() => {});
  if (m.count > 1) el("p", "meta", `${m.count} photos · swipe to see more`, box);
  el("h2", "", m.what, box); el("div", "price", m.price, box);
  el("p", "meta", `${statusName(m.status, gig)} · ${m.cat ?? "Other"} · ${m.where} · ${ago(m)}`, box);
  if (m.desc) el("p", "desc", m.desc, box);
  button(`👤 ${m.name} · View profile`, () => profile(m.seller, m.name));
  stars(box, m.seller, mine);
  const share = async () => {
    const url = location.origin + location.pathname + "?item=" + d.id;
    try {
      if (navigator.share) await navigator.share({title: m.what, text: `${m.what} · ${m.price} on Oya`, url});
      else { await navigator.clipboard.writeText(url); alert("Link copied."); }
    } catch (e) {}
  };
  if (mine) {
    const row = el("div", "chips", "", box);
    for (const status of ["available", "reserved", "sold"]) el("button", (m.status ?? "available") === status ? "chip on" : "chip", statusName(status, gig), row).onclick = () =>
      updateDoc(d.ref, {status}).then(() => detail({id: d.id, ref: d.ref, data: () => ({...m, status})})).catch(fail);
    button("Edit", () => {
      home(gig ? "Gigs" : "Market");
      const form = $("sell");
      form.dataset.edit = d.id; form.hidden = false;
      $("what").value = m.what; $("price").value = m.price; $("desc").value = m.desc ?? "";
      $("cat").value = m.cat ?? "Other"; $("region").value = m.state ?? ""; $("where").value = m.city ?? m.where;
      form.querySelector("button").textContent = "Save changes";
    });
    button("Share", share);
    button("Remove post", () => confirm("Remove this post?") && removeListing(d.ref).then(() => box.hidden = true).catch(fail));
  } else {
    if (m.status !== "sold") el("button", "primary", gig ? "Message poster" : "Message seller", box).onclick = async () => {
      await markBusiness(m.seller);
      openChat(m.seller, m.name, true);
      $("text").value = `Hi, is “${m.what}” still ${gig ? "open" : "available"}?`; setGo("send");
    };
    if (!gig) button("Start a deal", () => startDeal({seller: m.seller, sellerName: m.name, listing: d.id, title: m.what, price: m.price}));
    el("p", "safety", "🛡️ Stay safe: meet in a public place, check before you pay, and never share a PIN or code.", box);
    button("Share", share);
    button("Report post", () => report(m.seller, d.id));
  }
  button("Back", () => box.hidden = true);
  box.hidden = false;
}

async function emailOk() {
  const user = auth.currentUser;
  await user.reload();
  if (!user.emailVerified) {
    await sendEmailVerification(user).catch(() => {});
    alert(`Verify your email first. Open the link sent to ${user.email} (check spam), then tap Post again.`);
    return false;
  }
  await user.getIdToken(true);
  await setDoc(doc(db, "users", user.uid), {verified: true}, {merge: true});
  return true;
}

async function markStatus(user) {
  const me = doc(db, "users", user.uid);
  if (user.emailVerified) await setDoc(me, {verified: true}, {merge: true}).catch(() => {});
  const mine = await getDocs(query(collection(db, "listings"), where("seller", "==", user.uid), limit(1)));
  if (!mine.empty) await setDoc(me, {seller: true}, {merge: true});
}

function openRequest(d) {
  const old = d?.data?.();
  $("reqform").reset(); $("reqform").dataset.edit = old ? d.id : "";
  if (!$("rregion").options.length) {
    $("rregion").append(new Option("Choose state", ""), ...states.map(x => new Option(x)));
    $("rcat").append(...["Phones & tech", "Fashion", "Home", "Services", "Delivery", "Jobs", "Accommodation", "Other"].map(x => new Option(x)));
  }
  if (old) for (const [id, key] of [["rwhat", "what"], ["rcat", "cat"], ["rbudget", "price"], ["rdesc", "desc"], ["rregion", "state"], ["rcity", "city"]]) $(id).value = old[key] ?? "";
  $("reqform").querySelector("button").textContent = old ? "Save changes" : "Post request";
  $("reqform").hidden = false;
}

function requests() {
  markRead("requests", Date.now());
  $("find").hidden = false; $("find").value = ""; $("find").placeholder = "Search requests or city";
  list.className = "store";
  let only = "Open", latest, cat = "", region = "";
  const draw = () => {
    list.replaceChildren();
    const tabs = el("div", "tabs", "");
    el("button", "", "‹ Gigs", tabs).onclick = () => home("Gigs");
    for (const c of ["Open", "Mine"]) el("button", c === only ? "on" : "", c, tabs).onclick = () => { only = c; draw(); };
    const t = el("div", "ptitle", ""); el("h2", "", "Requests", t); el("p", "", "Post what you need or find offers", t);
    el("button", "act wide", "+ Post a Request").onclick = () => openRequest();
    const tools = el("div", "tools", "");
    const pick = (all, options, value, set) => {
      const menu = el("select", "", "", tools);
      menu.append(new Option(all, ""), ...options.map(x => new Option(x)));
      menu.value = value; menu.onchange = () => { set(menu.value); draw(); };
    };
    pick("All categories", ["Phones & tech", "Fashion", "Home", "Services", "Delivery", "Jobs", "Accommodation", "Other"], cat, v => cat = v);
    pick("All states", states, region, v => region = v);
    const posts = latest.docs.filter(d => { const m = d.data(); return m.kind === "request" && !blocked.has(m.seller) && (!cat || m.cat === cat) && (!region || m.state === region) && (only === "Mine" ? m.seller === auth.currentUser.uid : m.status !== "sold"); });
    if (!posts.length) empty("🙋", only === "Mine" ? "You haven't posted a request." : "No open requests yet. Ask for what you need.");
    posts.forEach(d => {
      const m = d.data(), box = el("div", "item card gig req", ""), info = el("div", "cardinfo", "", box);
      const who = el("div", "who", "", info);
      person(el("span", "av", (m.name || "?")[0].toUpperCase(), who), m.seller, m.name, true);
      el("div", "", `${m.name} · ${ago(m)}`, who);
      if (m.status === "sold") el("span", "tag state-sold", "Fulfilled", info);
      el("div", "title", m.what, info); el("div", "price", "Budget: " + m.price, info);
      el("div", "meta", m.where, info); el("span", "pill", m.cat, info);
      el("span", "cta", m.seller === auth.currentUser.uid ? "View offers →" : "Send offer →", info);
      box.onclick = () => detail(d);
    });
    search();
  };
  stops.push(onSnapshot(query(collection(db, "listings"), orderBy("at", "desc"), limit(60)), snap => { latest = snap; draw(); }, fail));
}

async function requestDetail(d) {
  const m = d.data(), me = auth.currentUser.uid, mine = m.seller === me, box = $("detail");
  const button = (label, run, into = box, main) => { const b = el("button", main ? "primary" : "", label, into); b.onclick = run; return b; };
  const chat = async (uid, name, text) => { await markBusiness(uid); openChat(uid, name, true); $("text").value = text; setGo("send"); };
  box.replaceChildren(); box.dataset.id = d.id; box.hidden = false;
  if (m.photo?.startsWith("data:image/")) el("img", "", "", box).src = m.photo;
  el("h2", "", m.what, box); el("div", "price", "Budget: " + m.price, box);
  el("p", "meta", `${m.status === "sold" ? "Fulfilled" : "Open"} · ${m.cat} · ${m.where} · ${ago(m)}`, box);
  if (m.desc) el("p", "desc", m.desc, box);
  button(`👤 ${m.name} · View profile`, () => profile(m.seller, m.name));
  const area = el("div", "offers", "", box);
  if (mine) {
    button(m.status === "sold" ? "Reopen request" : "Mark fulfilled", () => updateDoc(d.ref, {status: m.status === "sold" ? "available" : "sold"}).then(() => box.hidden = true).catch(fail));
    button("Edit request", () => { box.hidden = true; openRequest(d); });
    button("Remove request", () => confirm("Remove this request?") && removeListing(d.ref).then(() => box.hidden = true).catch(fail));
  } else button("Report request", () => report(m.seller, d.id));
  button("Back", () => box.hidden = true);
  try {
    if (mine) {
      const offers = (await getDocs(collection(d.ref, "offers"))).docs.sort((a, b) => amount(a) - amount(b));
      if (box.dataset.id !== d.id) return;
      el("b", "", `Offers (${offers.length}), lowest price first`, area);
      offers.forEach(o => {
        const x = o.data(), card = el("div", "item", "", area);
        el("div", "price", x.price, card); el("b", "", x.name, card);
        el("div", "meta", x.when, card); el("div", "desc", x.note, card);
        stars(card, o.id, false);
        button("Accept · create deal", () => startDeal({seller: o.id, sellerName: x.name, listing: d.id, title: m.what, price: x.price}), card, true);
        button("Message", () => chat(o.id, x.name, "").catch(fail), card);
        button("Decline", () => confirm("Decline this offer?") && deleteDoc(o.ref).then(() => detail(d)).catch(fail), card);
        button("View profile", () => profile(o.id, x.name), card);
      });
    } else if (m.status !== "sold") {
      const ref = doc(d.ref, "offers", me), old = (await getDoc(ref)).data() ?? {};
      if (box.dataset.id !== d.id) return;
      el("b", "", old.price ? "Your offer" : "Make an offer", area);
      const field = (hint, value, max) => { const i = el("input", "", "", area); i.placeholder = hint; i.value = value ?? ""; i.maxLength = max; return i; };
      const price = field("Your price", old.price, 30), when = field("When can you deliver?", old.when, 60), note = field("Short note", old.note, 300);
      const send1 = button(old.price ? "Update offer" : "Send offer", async () => {
        if (!price.value.trim()) return alert("Add your price.");
        send1.disabled = true;
        try {
          if (await emailOk()) {
            await setDoc(doc(db, "users", me), {seller: true}, {merge: true});
            await setDoc(ref, {price: price.value.trim(), when: when.value.trim(), note: note.value.trim(), name: auth.currentUser.displayName || "Someone", at: serverTimestamp()});
            await markBusiness(m.seller);
            const thread = idWith(m.seller) + "_biz";
            await setDoc(metaRef(thread, me), {open: true}, {merge: true});
            await send({text: `My offer for “${m.what}”: ${price.value.trim()}`}, thread);
            alert("Offer sent. Replies arrive under Chats, then Business.");
          }
        } catch (x) { fail(x); }
        send1.disabled = false;
      }, area, true);
    }
  } catch (e) { el("p", "note", "Could not load offers. Check that the latest rules are published.", area); }
}

async function storefront(uid) {
  const box = $("detail"), me = auth.currentUser.uid;
  box.replaceChildren(); box.dataset.id = "shop-" + uid; box.hidden = false;
  try {
    const [c, user, posts] = await Promise.all([card(uid), getDoc(doc(db, "users", uid)), getDocs(query(collection(db, "listings"), where("seller", "==", uid), limit(60)))]);
    if (box.dataset.id !== "shop-" + uid) return;
    const name = c.shop || user.data()?.name || "Store";
    if (c.cover?.startsWith("data:image/")) el("img", "", "", box).src = c.cover;
    el("h2", "", "🏪 " + name, box);
    el("p", "meta", [user.data()?.verified && "✓ Verified email", c.location, c.shopHours].filter(Boolean).join(" · "), box);
    if (c.shopAbout) el("p", "desc", c.shopAbout, box);
    stars(box, uid, uid === me);
    if (uid !== me) el("button", "primary", "Message store", box).onclick = () => markBusiness(uid).then(() => openChat(uid, user.data()?.name ?? name, true)).catch(fail);
    el("button", "", "Share store", box).onclick = async () => {
      const url = location.origin + location.pathname + "?shop=" + (c.username || uid);
      try {
        if (navigator.share) await navigator.share({title: name + " on Oya", url});
        else { await navigator.clipboard.writeText(url); alert("Store link copied."); }
      } catch (e) {}
    };
    const items = posts.docs.filter(d => (d.data().kind ?? "item") === "item" && d.data().status !== "sold");
    const find = el("input", "", "", box); find.placeholder = `Search ${items.length} products`;
    const grid = el("div", "grid", "", box);
    items.forEach(d => {
      const m = d.data(), tile = el("button", "mini", "", grid);
      if (m.photo?.startsWith("data:image/")) el("img", "", "", tile).src = m.photo;
      el("div", "", m.what, tile); el("div", "price", m.price, tile);
      tile.onclick = () => detail(d);
    });
    if (!items.length) el("p", "note", "No products listed yet.", box);
    find.oninput = () => [...grid.children].forEach(t => t.hidden = !t.textContent.toLowerCase().includes(find.value.toLowerCase()));
    el("button", "", "Back", box).onclick = () => box.hidden = true;
  } catch (e) { el("p", "note", "Could not load this store.", box); el("button", "", "Back", box).onclick = () => box.hidden = true; }
}

function startDeal(info) {
  draft = info;
  $("detail").hidden = true; $("dealform").reset();
  $("dwho").textContent = "With " + info.sellerName + ". They must accept before it counts.";
  $("dtitle").value = info.title; $("dprice").value = info.price; $("dealform").hidden = false;
}

async function myDeals() {
  const me = auth.currentUser.uid;
  const found = await Promise.all(["buyer", "seller"].map(k => getDocs(query(collection(db, "deals"), where(k, "==", me), limit(50)))));
  return found.flatMap(x => x.docs).sort((a, b) => (b.data().at?.toMillis() ?? 0) - (a.data().at?.toMillis() ?? 0));
}

function needsMe(d) {
  const x = d.data(), me = auth.currentUser.uid;
  return (x.seller === me && (x.status === "proposed" || x.status === "accepted")) || (x.buyer === me && x.status === "sent");
}

async function deals() {
  const v = view;
  list.className = "store";
  try {
    const all = await myDeals();
    if (v !== view) return;
    list.replaceChildren();
    el("p", "note", "Your deal history");
    if (!all.length) empty("🤝", "No deals yet. Accept an offer or tap Start a deal on a product.");
    all.forEach(d => {
      const x = d.data(), box = el("button", "item card gig", ""), info = el("div", "cardinfo", "", box);
      el("div", "title", x.title, info); el("div", "price", x.price, info);
      el("div", "meta", x.buyer === auth.currentUser.uid ? "Buying from " + x.sellerName : "Selling to " + x.buyerName, info);
      el("span", "pill", statusText[x.status], info);
      box.onclick = () => dealView(d);
    });
  } catch (e) { list.replaceChildren(); el("p", "note", "Could not load deals. Publish the latest Firebase rules."); }
}

function dealView(d) {
  const x = d.data(), me = auth.currentUser.uid, buying = x.buyer === me, box = $("detail");
  const other = buying ? x.seller : x.buyer;
  const button = (label, run, main) => el("button", main ? "primary" : "", label, box).onclick = run;
  const set = status => updateDoc(d.ref, {status, updated: serverTimestamp()}).then(() => { box.hidden = true; home("Deals"); }).catch(fail);
  const receipt = `Oya deal #${d.id.slice(0, 8).toUpperCase()}\nDate: ${x.at?.toDate().toLocaleDateString() ?? ""}\nBuyer: ${x.buyerName}\nSeller: ${x.sellerName}\nItem: ${x.title}\nPrice: ${x.price}\n${x.method}: ${x.details}\nStatus: ${statusText[x.status]}\nThis records an agreement. It is not proof of payment.`;
  box.replaceChildren(); box.dataset.id = "deal-" + d.id; box.hidden = false;
  el("h2", "", statusText[x.status], box); el("p", "desc receipt", receipt, box);
  if (!buying && x.status === "proposed") button("Accept deal", () => set("accepted"), true);
  if (!buying && x.status === "accepted") button("Mark as sent or ready", () => set("sent"), true);
  if (buying && x.status === "sent") button("I received it: complete deal", () => confirm("Only confirm if you received it.") && set("completed"), true);
  if (x.status === "proposed" || x.status === "accepted") button("Cancel deal", () => confirm("Cancel this deal?") && set("cancelled"));
  if (x.status === "accepted" || x.status === "sent") button("Report a problem", () => report(other, "deal:" + d.id, () => set("disputed")));
  if (x.status === "disputed") {
    el("p", "safety", "Your complaint is with Oya for review. Message the other person to try to settle it.", box);
    if (buying) button("Problem solved: complete deal", () => confirm("Confirm the problem is solved?") && set("completed"), true);
    button("Cancel this deal", () => confirm("Cancel this deal?") && set("cancelled"));
  }
  if (x.status === "completed") {
    const note = el("input", "", "", box); note.placeholder = "Your honest review"; note.maxLength = 300;
    const row = el("div", "chips", "", box);
    for (let n = 1; n <= 5; n++) el("button", "chip", n + "★", row).onclick = () =>
      setDoc(doc(db, "users", other, "reviews", d.id + "_" + me), {from: me, deal: d.id, stars: n, text: note.value.trim(), name: auth.currentUser.displayName || "User", at: serverTimestamp()})
        .then(() => row.textContent = "Review posted. Thank you.").catch(() => alert("You have already reviewed this deal, or the latest rules are not published."));
  }
  button("Message", () => markBusiness(other).then(() => openChat(other, buying ? x.sellerName : x.buyerName, true)).catch(fail));
  button("Share receipt", () => (navigator.share ? navigator.share({text: receipt}) : navigator.clipboard.writeText(receipt).then(() => alert("Receipt copied."))).catch(() => {}));
  button("Back", () => box.hidden = true);
}

function freshRequests(docs) {
  const since = lastRead("requests"), me = auth.currentUser.uid;
  return docs.filter(d => { const m = d.data(); return m.kind === "request" && m.seller !== me && !blocked.has(m.seller) && (m.at?.toMillis() ?? 0) > since; }).length;
}
