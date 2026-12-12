import { onCall } from 'firebase-functions/v2/https';
import { db, HttpsError, now, newId, requireAuth, myPlayer } from './common';

const INDIA_TZ = 'Asia/Kolkata';
const dayKey = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const value = (key: string) => parts.find(part => part.type === key)?.value || '';
  return `${value('year')}-${value('month')}-${value('day')}`;
};
const shiftDay = (key: string, days: number) => {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};
const asDate = (value: any): Date | null => {
  const date = value?.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
const fieldDay = (value: any) => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  const date = asDate(value);
  return date ? dayKey(date) : '';
};
const indiaDayBounds = (key: string) => {
  const start = new Date(`${key}T00:00:00+05:30`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
};

export const claimDailyCheckIn = onCall(async req => {
  const { email } = requireAuth(req);
  const player = await myPlayer(email);
  const today = dayKey();
  const yesterday = shiftDay(today, -1);
  const questQuery = db.collection('daily_quests').where('player_id', '==', player.id);
  const questRef = db.doc(`daily_quests/${player.id}_${today}`);
  const coinRef = db.doc(`coin_transactions/${player.id}_${today}_checkin`);
  const questId = newId();
  const coinId = newId();
  const createdAt = now();
  const expiresAt = new Date(Date.now() + 28 * 24 * 60 * 60 * 1000).toISOString();

  return db.runTransaction(async tx => {
    const [quests, coin] = await Promise.all([tx.get(questQuery), tx.get(coinRef)]);
    const todayQuest = quests.docs.find(s => fieldDay(s.data().quest_date) === today);
    if (todayQuest?.data().checked_in === true) {
      return { success: true, alreadyCheckedIn: true, streak: Number(todayQuest.data().checkin_streak || 0) };
    }
    const previous = quests.docs.find(s => fieldDay(s.data().quest_date) === yesterday && s.data().checked_in === true);
    const streak = previous ? Number(previous.data().checkin_streak || 0) + 1 : 1;
    const target = todayQuest?.ref || questRef;
    tx.set(target, {
      id: todayQuest?.data().id ?? questId,
      player_id: player.id,
      quest_date: today,
      checked_in: true,
      checkin_streak: streak,
      join_count: Number(todayQuest?.data().join_count || 0),
      win_count: Number(todayQuest?.data().win_count || 0),
      kill_count: Number(todayQuest?.data().kill_count || 0),
      claimed: todayQuest?.data().claimed === true,
      claimed_at: todayQuest?.data().claimed_at ?? null,
      created_at: todayQuest?.data().created_at || createdAt,
      updated_at: createdAt,
    }, { merge: true });
    if (!coin.exists) {
      tx.set(coinRef, {
        id: coinId, player_id: player.id, type: 'checkin', amount: 10,
        reference_note: 'Daily check-in', expires_at: expiresAt, created_at: createdAt,
      });
    }
    return { success: true, alreadyCheckedIn: false, streak, coinsAwarded: coin.exists ? 0 : 10 };
  });
});

export const claimDailyQuestReward = onCall(async req => {
  const { email } = requireAuth(req);
  const player = await myPlayer(email);
  const today = dayKey();
  const { start, end } = indiaDayBounds(today);
  const [registrationSnap, resultSnap] = await Promise.all([
    db.collection('registrations').where('player_id', '==', player.id).get(),
    db.collection('match_results').where('player_id', '==', player.id).get(),
  ]);
  const registrationsToday = registrationSnap.docs.filter(s => fieldDay(s.data().registered_at) === today).length;
  const results = resultSnap.docs.map(s => s.data());
  const matchIds = [...new Set(results.map(r => String(r.match_id)).filter(Boolean))].slice(0, 300);
  const matchDocs = matchIds.length
    ? await db.getAll(...matchIds.map(id => db.doc(`matches/${id}`)))
    : [];
  const matchDay = new Map(matchDocs.filter(s => s.exists).map(s => [String(s.id), fieldDay(s.data().updated_at)]));
  const todaysResults = results.filter(r => matchDay.get(String(r.match_id)) === today);
  const topThreeFinishes = todaysResults.filter(r => Number(r.rank_position) <= 3).length;
  const kills = todaysResults.reduce((sum, r) => sum + Math.max(0, Number(r.kills) || 0), 0);

  if (registrationsToday < 5 || topThreeFinishes < 5 || kills < 15) {
    throw new HttpsError('failed-precondition', 'Complete today’s goals first: 5 tournament joins, 5 top-three finishes and 15 kills.');
  }

  const questQuery = db.collection('daily_quests').where('player_id', '==', player.id);
  const coinRef = db.doc(`coin_transactions/${player.id}_${today}_daily_reward`);
  const rewardId = newId();
  const createdAt = now();
  const expiresAt = new Date(Date.now() + 28 * 24 * 60 * 60 * 1000).toISOString();
  return db.runTransaction(async tx => {
    const [quests, existingReward] = await Promise.all([tx.get(questQuery), tx.get(coinRef)]);
    const quest = quests.docs.find(s => fieldDay(s.data().quest_date) === today);
    if (!quest || quest.data().checked_in !== true) {
      throw new HttpsError('failed-precondition', 'Check in before claiming the daily quest reward.');
    }
    if (quest.data().claimed === true || existingReward.exists) {
      return { success: true, alreadyClaimed: true, coinsAwarded: 0 };
    }
    tx.update(quest.ref, { claimed: true, claimed_at: createdAt, updated_at: createdAt });
    tx.set(coinRef, {
      id: rewardId, player_id: player.id, type: 'win', amount: 100,
      reference_note: 'Daily Quest claim', expires_at: expiresAt, created_at: createdAt,
    });
    return { success: true, alreadyClaimed: false, coinsAwarded: 100 };
  });
});
