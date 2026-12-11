import { useCallback, useEffect, useRef } from 'react';
import { useLoadAction, useMutateAction } from '@arena/firebase-data';
import loadMyProfile from '@/actions/loadMyProfile';
import createMyProfile from '@/actions/createMyProfile';
import type { PlayerProfile } from '@/app/lib/types';

const REFERRAL_STORAGE_KEY = 'arena-pass-referral-code';

// Captures a `?ref=CODE` query param (e.g. from a shared referral link) and
// persists it locally so it survives the login redirect, then consumes it
// once when the player's profile is first created.
function captureReferralCode() {
  try {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) {
      localStorage.setItem(REFERRAL_STORAGE_KEY, ref);
    }
  } catch {
    // ignore (e.g. no window/localStorage access)
  }
}

function consumeReferralCode(): string | null {
  try {
    return localStorage.getItem(REFERRAL_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function useCurrentPlayer(userEmail: string, userName: string) {
  const [rows, loading, error, refresh] = useLoadAction(loadMyProfile, [], { userEmail });
  const [createProfile, creating, createError] = useMutateAction(createMyProfile);
  const attempted = useRef(false);
  const previousEmail = useRef(userEmail);
  if (previousEmail.current !== userEmail) {
    previousEmail.current = userEmail;
    attempted.current = false;
  }

  const profile: PlayerProfile | null = rows?.[0] ?? null;

  useEffect(() => {
    captureReferralCode();
  }, []);

  useEffect(() => {
    if (!loading && !profile && !attempted.current && userEmail) {
      attempted.current = true;
      const referredByCode = consumeReferralCode();
      createProfile({ userEmail, username: userName || userEmail.split('@')[0], avatarUrl: null, referredByCode })
        .then(() => {
          refresh();
        })
        .catch(err => {
          console.error('Failed to create player profile:', err);
          // Stop automatic retries: a denied/network write would otherwise loop forever.
          // The returned error is available to the screen so the user can retry after fixing it.
          attempted.current = true;
        });
    }
  }, [loading, profile, userEmail, userName, createProfile, refresh]);

  const stillResolving = !!userEmail && (loading || creating || (!profile && !attempted.current));
  const profileError = createError || error;
  const retryProfileSetup = useCallback(() => {
    attempted.current = false;
    void refresh();
  }, [refresh]);

  return [profile, stillResolving, profileError, refresh, retryProfileSetup] as const;
}
