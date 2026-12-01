// In-app voice and video calls (044), like Instagram: no phone numbers.
//
// How a call connects (WebRTC):
//  1. Caller: start_call -> a "ringing" row. The other phone hears about it
//     live (Realtime) and shows the incoming call screen.
//  2. They accept -> the row becomes "accepted".
//  3. Caller sends an OFFER (what it can send: audio/video formats), the
//     other phone replies with an ANSWER. Both then trade ICE candidates
//     (network routes) until one works. These go through call_signals.
//  4. Audio/video then flows phone to phone (or via the TURN relay).
//  5. Either side hangs up -> end_call: the row closes, the handshake data is
//     deleted and the chat gets "📞 Voice call · 4 min".

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Vibration } from "react-native";

import { CallScreen } from "@/components/call/call-screen";
import { useAuth } from "@/lib/auth";
import { fetchChatHeader, fetchMyChatPrefs } from "@/lib/chat";
import { callsUnavailable, loadRtc } from "@/lib/rtc";
import type { IceCandidate, IceServer, RtcPeer, RtcStream, SessionDescription } from "@/lib/rtc-types";
import { supabase } from "@/lib/supabase";

export type CallKind = "voice" | "video";
export type CallRow = {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  kind: CallKind;
  status: "ringing" | "accepted" | "declined" | "missed" | "ended";
  created_at: string;
  answered_at: string | null;
};
export type CallPhase = "outgoing" | "incoming" | "connecting" | "live" | "ended";
export type ActiveCall = {
  row: CallRow;
  outgoing: boolean; // I'm the caller
  phase: CallPhase;
  who: { title: string; avatar_path: string | null };
  liveSince: number | null; // when audio started (for the timer)
  endedText: string | null;
};

type Signal = { id: number; call_id: string; from_user: string; kind: "offer" | "answer" | "ice"; payload: unknown };

type CallContextValue = {
  active: ActiveCall | null;
  local: RtcStream | null;
  remote: RtcStream | null;
  muted: boolean;
  cameraOff: boolean;
  unavailable: string | null; // why calls can't work here (Expo Go), or null
  startCall: (conversationId: string, kind: CallKind) => Promise<void>;
  callTurfOwner: (turfId: string) => Promise<void>;
  accept: () => Promise<void>;
  decline: () => Promise<void>;
  hangUp: () => Promise<void>;
  toggleMute: () => void;
  toggleCamera: () => void;
  flipCamera: () => void;
};

const CallContext = createContext<CallContextValue | null>(null);

const RING_MS = 45000; // then it's a missed call

export function CallProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const me = session?.user.id ?? null;
  const [active, setActive] = useState<ActiveCall | null>(null);
  const [local, setLocal] = useState<RtcStream | null>(null);
  const [remote, setRemote] = useState<RtcStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  // Live call machinery (refs: used only inside callbacks, never to draw).
  const callId = useRef<string | null>(null);
  const peer = useRef<RtcPeer | null>(null);
  const localStream = useRef<RtcStream | null>(null);
  const remoteSet = useRef(false); // the other side's offer/answer is in
  const pendingIce = useRef<IceCandidate[]>([]); // routes that came too early
  const seen = useRef(new Set<number>()); // signals already handled
  const queue = useRef<Promise<void>>(Promise.resolve()); // handle signals in order
  const channels = useRef<ReturnType<typeof supabase.channel>[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const rpc = async (name: string, args: Record<string, unknown>) => {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw new Error(error.message);
    return data;
  };
  const sendSignal = useCallback(async (kind: Signal["kind"], payload: unknown) => {
    if (!callId.current) return;
    await supabase.rpc("send_call_signal", { p_call_id: callId.current, p_kind: kind, p_payload: payload });
  }, []);

  // Stop everything, show "Call ended" for a moment, then close the screen.
  const cleanup = useCallback((text: string) => {
    if (!callId.current) return;
    callId.current = null;
    Vibration.cancel();
    if (timer.current) clearTimeout(timer.current);
    localStream.current?.getTracks().forEach((t) => t.stop());
    localStream.current = null;
    peer.current?.close();
    peer.current = null;
    channels.current.forEach((c) => supabase.removeChannel(c));
    channels.current = [];
    remoteSet.current = false;
    pendingIce.current = [];
    seen.current = new Set();
    setActive((a) => (a ? { ...a, phase: "ended", endedText: text } : a));
    setTimeout(() => {
      setActive((a) => (a?.phase === "ended" ? null : a));
      setLocal(null);
      setRemote(null);
      setMuted(false);
      setCameraOff(false);
    }, 1600);
  }, []);

  // Subscribe to a Realtime channel and wait until it's really listening.
  const listen = useCallback((channel: ReturnType<typeof supabase.channel>) => {
    channels.current.push(channel);
    return new Promise<void>((resolve) => {
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") resolve();
      });
    });
  }, []);

  const flushIce = useCallback(async () => {
    const list = pendingIce.current;
    pendingIce.current = [];
    for (const c of list) await peer.current?.addIceCandidate(c).catch(() => {});
  }, []);

  // One handshake message from the other phone.
  const handleSignal = useCallback(
    async (s: Signal) => {
      const pc = peer.current;
      if (!pc || seen.current.has(s.id)) return;
      seen.current.add(s.id);
      if (s.kind === "offer") {
        await pc.setRemoteDescription(s.payload as SessionDescription);
        remoteSet.current = true;
        await flushIce();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSignal("answer", { type: answer.type, sdp: answer.sdp });
      } else if (s.kind === "answer") {
        await pc.setRemoteDescription(s.payload as SessionDescription);
        remoteSet.current = true;
        await flushIce();
      } else if (remoteSet.current) {
        await pc.addIceCandidate(s.payload as IceCandidate).catch(() => {});
      } else {
        pendingIce.current.push(s.payload as IceCandidate);
      }
    },
    [flushIce, sendSignal],
  );

  // Listen for this call's handshake messages (and catch up on any sent
  // before we were listening).
  const listenSignals = useCallback(
    async (id: string) => {
      const onSignal = (s: Signal) => {
        queue.current = queue.current.then(() => handleSignal(s)).catch(() => {});
      };
      await listen(
        supabase
          .channel(`call-signals:${id}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "call_signals", filter: `call_id=eq.${id}` }, (p) =>
            onSignal(p.new as Signal),
          ),
      );
      const { data } = await supabase.from("call_signals").select("*").eq("call_id", id).order("id");
      (data as Signal[] | null)?.forEach(onSignal);
    },
    [handleSignal, listen],
  );

  // The call's row: accepted / declined / ended by the other side.
  const listenRow = useCallback(
    (id: string, onAccepted?: () => void) =>
      listen(
        supabase
          .channel(`call-row:${id}`)
          .on("postgres_changes", { event: "UPDATE", schema: "public", table: "calls", filter: `id=eq.${id}` }, (p) => {
            const row = p.new as CallRow;
            if (row.status === "accepted") onAccepted?.();
            else if (row.status === "declined") cleanup("Call declined");
            else if (row.status === "missed") cleanup("No answer");
            else if (row.status === "ended") cleanup("Call ended");
          }),
      ),
    [cleanup, listen],
  );

  // Network helpers from our server, then a peer with my mic/camera on it.
  const makePeer = useCallback(
    async (id: string) => {
      const rtc = await loadRtc();
      const { data } = await supabase.functions.invoke("call-ice", { body: { callId: id } });
      const ice = (data ?? {}) as { iceServers?: IceServer[]; relay?: boolean };
      const pc = rtc.createPeer({
        iceServers: ice.iceServers ?? [{ urls: "stun:stun.l.google.com:19302" }],
        // relay only = through TURN, so neither person sees the other's network address
        iceTransportPolicy: ice.relay ? "relay" : "all",
      });
      const stream = localStream.current;
      stream?.getTracks().forEach((t) => pc.addTrack(t, stream));
      pc.addEventListener("icecandidate", (e: { candidate?: IceCandidate | null }) => {
        if (e.candidate)
          sendSignal("ice", { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex });
      });
      pc.addEventListener("track", (e: { streams?: RtcStream[] }) => {
        if (e.streams?.[0]) setRemote(e.streams[0]);
      });
      const onState = () => {
        const state = pc.connectionState ?? pc.iceConnectionState;
        if (state === "connected" || state === "completed") {
          setActive((a) => (a && a.phase !== "live" ? { ...a, phase: "live", liveSince: a.liveSince ?? Date.now() } : a));
        } else if (state === "failed") {
          const failed = callId.current;
          if (failed) rpc("end_call", { p_call_id: failed }).catch(() => {});
          cleanup("Couldn't connect. Try Wi-Fi.");
        }
      };
      pc.addEventListener("connectionstatechange", onState);
      pc.addEventListener("iceconnectionstatechange", onState);
      peer.current = pc;
      return pc;
    },
    [cleanup, sendSignal],
  );

  // Mic (and camera) first, so a "Don't allow" never rings the other person.
  const getMedia = useCallback(async (kind: CallKind) => {
    const rtc = await loadRtc();
    try {
      const stream = await rtc.getMedia(kind === "video");
      localStream.current = stream;
      setLocal(stream);
    } catch (e) {
      // Say "allow" only when permission really was refused; otherwise the real reason.
      const name = e instanceof Error ? e.name : "";
      const message = e instanceof Error ? e.message : String(e);
      if (name === "NotAllowedError" || name === "SecurityError" || /permission|denied|not allowed/i.test(message)) {
        throw new Error(
          kind === "video"
            ? "LFG isn't allowed to use the camera and microphone. Allow them in your phone or browser settings, then try again."
            : "LFG isn't allowed to use the microphone. Allow it in your phone or browser settings, then try again.",
        );
      }
      if (name === "NotFoundError") throw new Error(kind === "video" ? "No camera or microphone found." : "No microphone found.");
      if (name === "NotReadableError") throw new Error("Another app is using the microphone or camera. Close it and try again.");
      throw new Error(`Couldn't start the call: ${message}`);
    }
  }, []);

  const who = async (conversationId: string) => {
    const h = await fetchChatHeader(conversationId).catch(() => null);
    return { title: h?.title ?? "LFG call", avatar_path: h?.avatar_path ?? null };
  };

  // ---------- calling out ----------
  const begin = useCallback(
    async (start: () => Promise<CallRow>, kind: CallKind) => {
      if (callsUnavailable) throw new Error(callsUnavailable);
      if (callId.current) throw new Error("You're already in a call.");
      await getMedia(kind);
      let row: CallRow;
      try {
        row = await start();
      } catch (e) {
        localStream.current?.getTracks().forEach((t) => t.stop());
        localStream.current = null;
        setLocal(null);
        throw e;
      }
      callId.current = row.id;
      setActive({ row, outgoing: true, phase: "outgoing", who: await who(row.conversation_id), liveSince: null, endedText: null });
      await listenSignals(row.id);
      await listenRow(row.id, async () => {
        // They picked up: make the offer.
        setActive((a) => (a ? { ...a, phase: "connecting" } : a));
        if (timer.current) clearTimeout(timer.current);
        try {
          const pc = await makePeer(row.id);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await sendSignal("offer", { type: offer.type, sdp: offer.sdp });
        } catch {
          rpc("end_call", { p_call_id: row.id }).catch(() => {});
          cleanup("Couldn't connect.");
        }
      });
      // Nobody answered.
      timer.current = setTimeout(() => {
        rpc("end_call", { p_call_id: row.id }).catch(() => {});
        cleanup("No answer");
      }, RING_MS);
    },
    [cleanup, getMedia, listenRow, listenSignals, makePeer, sendSignal],
  );

  const startCall = useCallback(
    (conversationId: string, kind: CallKind) =>
      begin(async () => (await rpc("start_call", { p_conversation_id: conversationId, p_kind: kind })) as CallRow, kind),
    [begin],
  );
  const callTurfOwner = useCallback(
    (turfId: string) => begin(async () => (await rpc("call_turf_owner", { p_turf_id: turfId })) as CallRow, "voice"),
    [begin],
  );

  // ---------- being called ----------
  useEffect(() => {
    if (!me) return;
    const channel = supabase
      .channel(`incoming-calls:${me}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "calls", filter: `callee_id=eq.${me}` }, async (p) => {
        const row = p.new as CallRow;
        if (row.status !== "ringing" || callId.current) return; // already in a call
        // calls muted for this chat: no ringing (it shows as a missed call)
        const prefs = await fetchMyChatPrefs(row.conversation_id).catch(() => null);
        if (prefs?.calls_muted || callId.current) return;
        callId.current = row.id;
        setActive({ row, outgoing: false, phase: "incoming", who: await who(row.conversation_id), liveSince: null, endedText: null });
        Vibration.vibrate([0, 700, 900], true); // buzz until answered
        listenRow(row.id); // the caller may give up
        timer.current = setTimeout(() => cleanup("Missed call"), RING_MS + 5000);
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [me, cleanup, listenRow]);

  const accept = useCallback(async () => {
    const a = active;
    if (!a || !callId.current) return;
    Vibration.cancel();
    if (timer.current) clearTimeout(timer.current);
    setActive({ ...a, phase: "connecting" });
    try {
      await getMedia(a.row.kind);
      await makePeer(a.row.id);
      await listenSignals(a.row.id); // ready for the offer before saying yes
      await rpc("answer_call", { p_call_id: a.row.id, p_accept: true });
    } catch (e) {
      rpc("end_call", { p_call_id: a.row.id }).catch(() => {});
      cleanup(e instanceof Error ? e.message : "Couldn't connect.");
    }
  }, [active, cleanup, getMedia, listenSignals, makePeer]);

  const decline = useCallback(async () => {
    const id = callId.current;
    if (!id) return;
    cleanup("Declined");
    await rpc("answer_call", { p_call_id: id, p_accept: false }).catch(() => {});
  }, [cleanup]);

  const hangUp = useCallback(async () => {
    const id = callId.current;
    if (!id) return;
    cleanup("Call ended");
    await rpc("end_call", { p_call_id: id }).catch(() => {});
  }, [cleanup]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    localStream.current?.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  }, [muted]);

  const toggleCamera = useCallback(() => {
    const next = !cameraOff;
    localStream.current?.getVideoTracks().forEach((t) => (t.enabled = !next));
    setCameraOff(next);
  }, [cameraOff]);

  const flipCamera = useCallback(() => {
    localStream.current?.getVideoTracks().forEach((t) => t._switchCamera?.());
  }, []);

  const value: CallContextValue = {
    active,
    local,
    remote,
    muted,
    cameraOff,
    unavailable: callsUnavailable,
    startCall,
    callTurfOwner,
    accept,
    decline,
    hangUp,
    toggleMute,
    toggleCamera,
    flipCamera,
  };

  return (
    <CallContext.Provider value={value}>
      {children}
      <CallScreen />
    </CallContext.Provider>
  );
}

export function useCalls() {
  const value = useContext(CallContext);
  if (!value) throw new Error("useCalls must be used inside <CallProvider>");
  return value;
}
