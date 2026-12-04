(() => {
  'use strict';
  // Track references only. Never attach an audio processor, clone tracks, or
  // read samples. The call is untouched apart from observing peer connections.
  const Native = window.RTCPeerConnection;
  if (!Native || window.__dcTrackDiagnostic) return;
  const connections = new Set();
  const observed = new Proxy(Native, {
    construct(target, args, newTarget) {
      const pc = Reflect.construct(target, args, newTarget);
      connections.add(pc);
      pc.addEventListener('connectionstatechange', () => {
        if (pc.connectionState === 'closed') connections.delete(pc);
      });
      return pc;
    }
  });
  window.RTCPeerConnection = observed;
  if (window.webkitRTCPeerConnection === Native) window.webkitRTCPeerConnection = observed;
  Object.defineProperty(window, '__dcTrackDiagnostic', { value: () => {
    const local = new Set(), remote = new Set();
    let activeConnections = 0;
    for (const pc of connections) {
      if (pc.connectionState !== 'connected') continue;
      activeConnections++;
      for (const sender of pc.getSenders()) {
        const track = sender.track;
        if (track?.kind === 'audio' && track.readyState === 'live') local.add(track.id);
      }
      for (const receiver of pc.getReceivers()) {
        const track = receiver.track;
        if (track?.kind === 'audio' && track.readyState === 'live' && !track.muted) remote.add(track.id);
      }
    }
    return { activeConnections, localTracks: local.size, remoteTracks: remote.size };
  }});
})();
