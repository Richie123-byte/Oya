"use strict";

function showCall(name, state, incoming) {
  $("call").classList.toggle("video", !!call?.video);
  $("who").textContent = name; $("callav").textContent = name[0].toUpperCase(); $("state").textContent = state;
  $("answer").hidden = !incoming; $("call").hidden = false;
  $("mute").hidden = $("camoff").hidden = $("flip").hidden = true;
  face("mute", "mic", "Mute"); face("camoff", "vidbtn", "Camera off"); face("flip", "flip", "Flip");
  face("answer", "callbtn", "Answer"); face("hang", "callbtn", incoming ? "Decline" : "End");
}

function endCall(remove = true) {
  const c = call;
  if (!c) return;
  call = null;
  stopRing();
  c.stop?.(); clearTimeout(c.timer); clearInterval(c.clock);
  if (c.since && c.ref && auth.currentUser) updateDoc(logRef(auth.currentUser.uid, c.ref.id), {answered: true, secs: Math.round((Date.now() - c.since) / 1000)}).catch(() => {});
  c.mic?.getTracks().forEach(t => t.stop()); c.pc?.close();
  if (remove && c.ref) deleteDoc(c.ref).catch(() => {});
  $("remote").srcObject = $("mine").srcObject = null; $("call").hidden = true;
}

async function connect(c) {
  const mic = await navigator.mediaDevices.getUserMedia({audio: true, video: c.video ? {facingMode: "user", width: {ideal: 480}} : false});
  if (c !== call) { mic.getTracks().forEach(t => t.stop()); throw new Error("ended"); }
  c.mic = mic;
  $("mute").hidden = false; $("camoff").hidden = $("flip").hidden = !c.video;
  if (c.video) $("mine").srcObject = mic;
  c.pc = new RTCPeerConnection({iceServers: [{urls: "stun:stun.l.google.com:19302"}]});
  mic.getTracks().forEach(t => c.pc.addTrack(t, mic));
  c.pc.ontrack = e => { $("remote").srcObject = e.streams[0]; $("remote").play().catch(() => {}); };
  c.pc.onconnectionstatechange = () => {
    if (c.pc.connectionState === "connected" && c === call) {
      clearTimeout(c.timer); $("state").textContent = "Connected";
      c.since ??= Date.now();
      clearInterval(c.clock);
      c.clock = setInterval(() => $("state").textContent = span((Date.now() - c.since) / 1000), 1000);
    }
    if (c.pc.connectionState === "failed") $("state").textContent = "Could not connect. Try Wi-Fi.";
  };
}

function callFailed(c, e) {
  if (c !== call) return;
  endCall();
  if (e.code === "permission-denied") return alert("You can call once they add you to their contacts or reply to you.");
  if (e.name === "NotAllowedError") return alert("Allow the microphone (and camera for video) in your browser's site settings, then try again.");
  alert("Call failed: " + (e.code || e.message));
}

async function startCall(uid, name, video) {
  if (call) return;
  const c = call = {video};
  showCall(name, "Calling…", false);
  try {
    await connect(c);
    await c.pc.setLocalDescription(await c.pc.createOffer());
    await gathered(c.pc);
    if (c !== call) return;
    c.ref = doc(collection(db, "calls"));
    await setDoc(c.ref, {from: auth.currentUser.uid, to: uid, name: auth.currentUser.displayName || "Oya user",
      offer: c.pc.localDescription.sdp, video, at: serverTimestamp()});
    if (c !== call) return;
    logCall(c.ref.id, uid, name, video);
    c.timer = setTimeout(() => c === call && endCall(), 45000);
    c.stop = onSnapshot(c.ref, snap => {
      if (c !== call) return;
      if (!snap.exists()) return endCall(false);
      const sdp = snap.data().answer;
      if (sdp && !c.answered) {
        c.answered = true; updateDoc(logRef(auth.currentUser.uid, c.ref.id), {answered: true}).catch(() => {}); $("state").textContent = "Connecting…";
        c.pc.setRemoteDescription({type: "answer", sdp}).catch(e => callFailed(c, e));
      }
    }, e => callFailed(c, e));
  } catch (e) { callFailed(c, e); }
}

function listenForCalls(user) {
  stopRinging = onSnapshot(query(collection(db, "calls"), where("to", "==", user.uid)), snap => {
    snap.docChanges().forEach(({type, doc: d}) => {
      const m = d.data();
      if (type === "removed" && call?.ref?.id === d.id) endCall(false);
      if (type === "added" && !call && !blocked.has(m.from) && Math.abs(Date.now() - (m.at?.toMillis() ?? 0)) < 120000) {
        call = {ref: d.ref, offer: m.offer, video: !!m.video};
        showCall(m.name, m.video ? "Incoming video call" : "Incoming voice call", true);
        ring();
      }
    });
  }, fail);
}

function logCall(id, uid, name, video) {
  const me = auth.currentUser.uid, base = {video, answered: false, at: serverTimestamp()};
  setDoc(logRef(me, id), {...base, other: uid, name, out: true}).catch(() => {});
  setDoc(logRef(uid, id), {...base, other: me, name: auth.currentUser.displayName || "Oya user", out: false}).catch(() => {});
}

function span(seconds) {
  const t = Math.floor(seconds), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, two = n => String(n).padStart(2, "0");
  return h ? `${h}:${two(m)}:${two(t % 60)}` : `${m}:${two(t % 60)}`;
}

function callLog() {
  const log = collection(db, "users", auth.currentUser.uid, "history");
  let only = "All", latest;
  markRead("calls", Date.now()); missed = 0; showBadges();
  const draw = () => {
    list.replaceChildren();
    pageTitle("Calls", "Your voice and video calls");
    const chips = el("div", "chips", "");
    for (const c of ["All", "Missed"]) el("button", c === only ? "chip on" : "chip", c, chips).onclick = () => { only = c; draw(); };
    const docs = latest.docs.filter(d => only === "All" || (!d.data().out && !d.data().answered));
    if (!docs.length) return empty("📞", only === "All" ? "No calls yet. Open a chat and tap the phone icon." : "No missed calls.");
    docs.forEach(d => {
      const m = d.data(), row = el("button", "row", ""), missed = !m.out && !m.answered;
      el("span", "av", (m.name || "?")[0].toUpperCase(), row);
      const info = el("div", "info", "", row);
      el("b", "", m.name, info);
      const kind = m.out ? (m.answered ? "↗ Outgoing" : "↗ No answer") : (missed ? "↙ Missed" : "↙ Incoming");
      const date = (m.at?.toDate() ?? new Date()).toLocaleString([], {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
      el("div", missed ? "missed" : "", `${kind} ${m.video ? "video" : "voice"}${m.secs ? " · " + span(m.secs) : ""} · ${date}`, info);
      row.onclick = () => startCall(m.other, m.name, !!m.video);
      const acts = el("span", "cacts", "", row);
      for (const video of [false, true]) {
        const b = el("span", "cact", "", acts);
        b.innerHTML = glyph(video ? "video" : "phone");
        b.onclick = e => { e.stopPropagation(); startCall(m.other, m.name, video); };
      }
    });
    el("button", "link", "Clear call history").onclick = () => wipe(log).catch(fail);
  };
  stops.push(onSnapshot(query(log, orderBy("at", "desc"), limit(40)), snap => { latest = snap; draw(); }, fail));
}

function tone(notes, seconds) {
  const rate = 8000, n = rate * seconds, v = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at, t) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); text(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  text(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate, note = notes.find(([, start]) => t >= start && t < start + 0.2);
    v.setInt16(44 + i * 2, note ? Math.sin(2 * Math.PI * note[0] * t) * 24000 : 0, true);
  }
  return URL.createObjectURL(new Blob([v.buffer], {type: "audio/wav"}));
}

function beep() { ping.src = pingURL; ping.play().catch(() => {}); }

function stopRing() { ringSound.pause(); }

function ring() { ringSound.src = ringURL; ringSound.play().catch(() => {}); navigator.vibrate?.([400, 200, 400]); }

function face(id, icon, label) { $(id).innerHTML = `<span>${svg(icon)}</span><small>${label}</small>`; }
