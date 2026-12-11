import { action } from '@arena/firebase-data';

// Looks up an active player by exact username (case-insensitive) for the
// "Send to Player" transfer flow. Excludes the sender so self-transfers are
// never offered as a valid recipient.
function findTransferRecipient() {
  return action('findTransferRecipient', 'SQL', {
    datasourceName: 'Arena League DB',
    query: `
      SELECT p.id, p.username, p.avatar_url
      FROM player_profiles p
      WHERE LOWER(p.username) = LOWER({{params.username}}::text)
        AND p.status = 'active'
        AND p.id != {{params.senderPlayerId}}::int
      LIMIT 2;
    `,
  });
}

export default findTransferRecipient;
