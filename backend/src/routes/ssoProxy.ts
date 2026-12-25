import { Request, Response } from 'express';
import fetch from 'node-fetch';

const SSO_API_BASE = (process.env.SSO_API_BASE_URL as string) || 'https://vercel.com/sso-api';

// Safety guard: do not let the app accidentally trust the broken Vercel alias.
if (
  process.env.CORS_ORIGIN &&
  process.env.CORS_ORIGIN.includes('frontend-anshp2910s-projects.vercel.app')
) {
  console.error(
    '[ssoProxy] CORS_ORIGIN is set to the broken Vercel alias.',
    'Do not use https://frontend-anshp2910s-projects.vercel.app until its alias is fixed.',
  );
}

export function ssoProxyRouter() {
  return async (req: Request, res: Response) => {
    try {
      // Build the target URL with query parameters
      const url = new URL(SSO_API_BASE);
      // Copy all query params from the incoming request
      Object.entries(req.query).forEach(([key, value]) => {
        if (Array.isArray(value)) {
          value.forEach(v => {
            if (typeof v === 'string') {
              url.searchParams.append(key, v);
            }
          });
        } else if (typeof value === 'string') {
          url.searchParams.set(key, value);
        }
      });

      // Forward the request method, headers, and body if applicable
      const response = await fetch(url.toString(), {
        method: req.method,
        headers: {
          // Forward common headers
          'Content-Type': req.headers['content-type'] || 'application/json',
          // Forward any auth headers if needed
          ...(req.headers['authorization'] ? { 'Authorization': req.headers['authorization'] } : {}),
          ...(req.headers['content-type'] ? { 'Content-Type': req.headers['content-type'] } : {}),
        },
        // For GET/HEAD/DELETE we can send body as undefined
        body: ['GET', 'HEAD', 'DELETE'].includes(req.method?.toUpperCase()) ? undefined : req,
      });

      // Get response status and content
      const data = await response.text(); // or response.json() if you expect JSON
      const contentType = response.headers.get('content-type') || 'application/json';

      // Set CORS header to allow the frontend origin
      res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type');

      // Send the response
      res.status(response.status).setHeader('Content-Type', contentType).send(data);
    } catch (err) {
      console.error('SSO proxy error:', err);
      res.status(500).json({ error: 'Proxy failed' });
    }
  };
}