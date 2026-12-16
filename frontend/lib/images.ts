// Product photos from the original data live on Cloudinary, which next.config.js allows Next.js
// to resize. An admin may paste a link from another site; such images are shown as they are
// (unoptimized) instead of breaking the page with "hostname is not configured".
// Must match images.remotePatterns in next.config.js.
const OPTIMIZED_HOST = 'res.cloudinary.com';
const OPTIMIZED_PATH = '/eskalate/';

export function canOptimize(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === OPTIMIZED_HOST && u.pathname.startsWith(OPTIMIZED_PATH);
  } catch {
    return false;
  }
}
