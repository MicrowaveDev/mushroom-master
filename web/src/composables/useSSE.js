/**
 * SSE composable for challenge mode real-time events.
 *
 * Opens an EventSource to /api/game-run/:id/events when in challenge mode prep screen.
 * Handles: opponent ready/unready, round result, opponent abandon, run ended.
 *
 */
export function useSSE(state, { round, complete }) {
  let eventSource = null;

  function connect() {
    disconnect();
    if (!state.gameRun || state.gameRun.mode !== 'challenge') return;
    if (!state.sessionKey) return;

    const gameRunId = state.gameRun.id;
    let receivedBattle = false;
    const url = `/api/game-run/${state.gameRun.id}/events`;
    eventSource = new EventSource(url, {
      // Note: EventSource doesn't support custom headers natively.
      // The session key is passed via cookie or query param fallback.
      // For now, we rely on the cookie-based auth that the server already supports.
    });

    // Workaround: append session key as query param since EventSource doesn't support headers
    const urlWithAuth = `${url}?sessionKey=${encodeURIComponent(state.sessionKey)}`;
    eventSource.close();
    eventSource = new EventSource(urlWithAuth);

    eventSource.addEventListener('ready', (e) => {
      try {
        const data = JSON.parse(e.data);
        state.opponentReady = !!data.ready;
      } catch { /* ignore malformed */ }
    });

    function finish() {
      if (!receivedBattle && state.screen === 'prep' && state.gameRun?.id === gameRunId) {
        disconnect();
        complete(gameRunId);
      }
    }

    eventSource.addEventListener('round_result', async (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.lastRound?.battleId) {
          receivedBattle = true;
          if (state.gameRun?.id === gameRunId) await round(data);
        } else if (data.status === 'completed' || data.status === 'abandoned') {
          finish();
        }
      } catch { /* ignore malformed */ }
    });
    eventSource.addEventListener('opponent_abandoned', finish);
    eventSource.addEventListener('run_ended', finish);

    eventSource.onopen = () => {
      // [Req 12-A] Surface a "reconnected" recovery state to the user — they
      // see the disconnected banner clear automatically when the stream is back.
      state.sseConnected = true;
    };

    eventSource.onerror = () => {
      // EventSource auto-reconnects on error; we mark the stream as disconnected
      // so the UI can render a reconnection banner ([Req 12-A]). The opponent
      // ready indicator is reset because we no longer trust its freshness.
      state.sseConnected = false;
      state.opponentReady = false;
    };
  }

  function disconnect() {
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    state.opponentReady = false;
    state.sseConnected = false;
  }

  return { connect, disconnect };
}
