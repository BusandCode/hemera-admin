/**
 * Generates a random password. Guaranteed to contain at least one of each:
 * uppercase, lowercase, digit, symbol. Uses crypto.getRandomValues so it's
 * cryptographically random (not Math.random).
 */
export function generatePassword(length = 16): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I, O
  const lower = 'abcdefghijkmnpqrstuvwxyz'; // no l, o
  const digits = '23456789'; // no 0, 1
  const symbols = '!@#$%&*+-?';
  const all = upper + lower + digits + symbols;

  const rand = (max: number) => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % max;
  };

  const pick = (str: string) => str[rand(str.length)];

  // Ensure at least one of each
  const required = [pick(upper), pick(lower), pick(digits), pick(symbols)];

  // Fill the rest
  const remaining = Array.from({ length: Math.max(0, length - 4) }, () => pick(all));

  // Shuffle
  const chars = [...required, ...remaining];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
