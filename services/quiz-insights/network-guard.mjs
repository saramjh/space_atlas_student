// The network token is a SHORT-LIVED pseudonym, not an anonymous learner ID.
// IPs are read from Cloudflare's edge metadata and never written to D1.
const encoder = new TextEncoder();
export const NETWORK_DAILY_CAP = 8;
export const MIN_NETWORK_DAYS_FOR_PREVIEW = 10;

export async function networkToken(secret, ip, day, path, version) {
  // Fail closed if the configured secret or Cloudflare-provided address is
  // absent. Do not fall back to a static salt, an unkeyed hash, or fake IP.
  if (typeof secret !== 'string' || secret.length < 32 ||
      typeof ip !== 'string' || ip.length < 3 || ip.length > 48 ||
      typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      typeof path !== 'string' || !path.startsWith('/') ||
      typeof version !== 'string' || !/^p-[0-9a-f]{16}$/.test(version)) {
    throw new Error('Network pseudonymisation not configured');
  }
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret),
    {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key,
    encoder.encode(`${day}\u0000${path}\u0000${version}\u0000${ip}`)));
  // 128 HMAC bits are sufficient for avoiding accidental collisions within
  // a small daily counter. Never return the value to the browser or logs.
  return Array.from(signature.slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
}
