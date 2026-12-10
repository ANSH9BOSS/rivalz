import { useCallback, useEffect, useRef, useState } from 'react';
import { BRAND_CONFIG } from '../config/brand';
import { useAudio } from '../engine/audio/AudioContext';
import { hapticFeedbackController } from '../engine/interaction/HapticFeedbackController';
import { interactionBus } from '../engine/interaction/InteractionDirector';

export function useCopyServerIp() {
  const { playSfx } = useAudio();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const copyIp = useCallback(async () => {
    const address = BRAND_CONFIG.serverAddress;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(address);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = address;
        textarea.setAttribute('readonly', 'true');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copiedOk = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (!copiedOk) {
          throw new Error('Clipboard command declined');
        }
      }
      setCopied(true);
      playSfx('copy');
      hapticFeedbackController.triggerHaptic('copy');
      interactionBus.emitClickFeedback({
        kind: 'copy-success',
        label: 'IP COPIED',
      });
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2200);
      return true;
    } catch {
      return false;
    }
  }, [playSfx]);

  return {
    serverAddress: BRAND_CONFIG.serverAddress,
    copied,
    copyIp,
  };
}
