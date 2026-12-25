(function () {
  'use strict';

  let pendingSolveTimer = null;

  function cancelPending() {
    clearTimeout(pendingSolveTimer);
    pendingSolveTimer = null;
  }

  // Centralized GameShell helpers for mode lifecycle, context creation, and progress persistence
  function createModeContext(opts) {
    const {
      q,
      getCardImageSrc,
      getSettings,
      isSolved,
      setSolved,
      setFeedback,
      onRecordSolved,
      clearRepeatTimer,
      isStillOnQuestion
    } = opts;

    const AQ = window.AudioQueueManager;
    const GE = window.GameEngine;

    return {
      getCardImageSrc,
      speakPhrase: (text, key) => AQ.speakPhrase(text, key),
      playOptionalSfx: (sfxKey) => AQ.playOptionalSfx(sfxKey),
      playSequence: (items) => AQ.playSequence(items),
      playTrink: () => AQ.playTrink(),
      playTick: (freq, dur) => AQ.playTick(freq, dur),
      cancelAudio: () => AQ.cancelAll(),
      getSettings,
      isSolved,
      setFeedback: (text, key) => {
        setFeedback(text ? { text, audioKey: key || null } : null);
      },
      playPrompt: (text, key) => {
        if (clearRepeatTimer) clearRepeatTimer();
        const playBtn = document.getElementById('play-btn');
        if (playBtn) {
          playBtn.classList.add('pulse');
          setTimeout(() => playBtn.classList.remove('pulse'), 1400);
        }
        return AQ.speakPhrase(text, key);
      },
      markSolved: (feedbackText, feedbackKey) => {
        if (isSolved()) return;
        setSolved(true);
        cancelPending();
        if (clearRepeatTimer) clearRepeatTimer();
        AQ.playTrink();
        if (onRecordSolved) onRecordSolved(q);

        const settings = getSettings();
        const fallbackPraise = settings.praise && GE ? GE.pickRandomPraise() : null;
        const fbText = feedbackText || (fallbackPraise ? fallbackPraise.text : null);
        const fbKey = feedbackKey || (fallbackPraise && !feedbackText ? fallbackPraise.key : null);
        setFeedback(fbText ? { text: fbText, audioKey: fbKey } : null);

        if (fbText) {
          pendingSolveTimer = setTimeout(async () => {
            await AQ.speakPhrase(fbText, fbKey);
            if (isSolved() && isStillOnQuestion()) {
              const nextBtn = document.getElementById('next-btn');
              if (nextBtn) nextBtn.classList.add('visible');
            }
          }, 300);
        } else {
          pendingSolveTimer = setTimeout(() => {
            if (isSolved() && isStillOnQuestion()) {
              const nextBtn = document.getElementById('next-btn');
              if (nextBtn) nextBtn.classList.add('visible');
            }
          }, 320);
        }
      }
    };
  }

  window.GameShell = {
    createModeContext,
    cancelPending
  };
})();
