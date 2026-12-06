import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { observerAPI } from './api';
import { getObserverPreferences, type ObserverPreferences } from './observerPreferences';
import { useAuthStore } from '../../store/useAuthStore';

function playNotificationTone(): void {
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) return;

  const context = new AudioContextConstructor();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = 740;
  gain.gain.setValueAtTime(0.08, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.18);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.18);
  oscillator.onended = () => { void context.close(); };
}

export const ObserverNotificationMonitor: React.FC = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const seenIds = useRef<Set<string> | null>(null);

  const inbox = useQuery({
    queryKey: ['observer', 'inbox', userId],
    queryFn: observerAPI.inbox,
    enabled: userId !== undefined,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    seenIds.current = null;
  }, [userId]);

  useEffect(() => {
    if (!userId || !inbox.data) return;
    const currentIds = new Set(inbox.data.data.map((item) => item.id));

    if (seenIds.current === null) {
      seenIds.current = currentIds;
      return;
    }

    const newItems = inbox.data.data.filter((item) => !seenIds.current?.has(item.id));
    seenIds.current = currentIds;
    if (newItems.length === 0) return;

    let preferences: ObserverPreferences;
    try {
      preferences = getObserverPreferences(userId);
    } catch (error) {
      window.dispatchEvent(new CustomEvent('observer:preferences-error', {
        detail: error instanceof Error ? error.message : 'Observer settings could not be read.',
      }));
      return;
    }

    if (preferences.soundAlerts) {
      try {
        playNotificationTone();
      } catch {
        window.dispatchEvent(new CustomEvent('observer:notification-sound-unavailable'));
      }
    }

    if (preferences.browserAlerts && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        newItems.forEach((item) => {
          new Notification(item.title, {
            body: item.body,
            tag: `observer-inbox-${item.id}`,
          });
        });
      } catch (error) {
        window.dispatchEvent(new CustomEvent('observer:notification-error', {
          detail: error instanceof Error ? error.message : 'Browser notifications could not be shown.',
        }));
      }
    }
  }, [inbox.data, userId]);

  return null;
};
