// The 2027 branding is now the live site. Every visitor AND every crawler gets
// the store under /b/, served at the SAME clean URLs via an internal rewrite, so
// the address bar and all indexed URLs stay unchanged. The old pages at the repo
// root are kept only as a dormant fallback (restore the 50/50 split from git to
// roll back). Direct /b/… and the API/asset/sub-app paths are excluded below.
import { next, rewrite } from '@vercel/edge';

export const config = {
  matcher: '/((?!b/|api/|assets/|css/|fonts/|_vercel|rsvp|checkin|wellness-event|sportpharm-pharmacy-check-in).*)',
};

export default function middleware(request) {
  const url = new URL(request.url);
  const path = url.pathname;

  // Only rewrite real pages: the root, extensionless paths, or *.html. Assets pass through.
  const isPage = path === '/' || path.endsWith('.html') || !/\.[a-z0-9]+$/i.test(path);
  if (!isPage) return next();

  const dest = new URL(request.url);
  dest.pathname = '/b' + (path === '/' ? '/index.html' : path);
  return rewrite(dest);
}
