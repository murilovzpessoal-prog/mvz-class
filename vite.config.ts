import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Middleware local para executar /api/adm durante vite dev e vite preview
function localApiMiddleware() {
  const attach = (middlewares: any) => {
    middlewares.use('/api/adm', async (req: any, res: any) => {
      try {
        const urlObj = new URL(req.url || '', 'http://localhost');
        req.query = Object.fromEntries(urlObj.searchParams.entries());

        if (req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE') {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
          }
          const rawBody = Buffer.concat(chunks).toString('utf8');
          try {
            req.body = rawBody ? JSON.parse(rawBody) : {};
          } catch {
            req.body = {};
          }
        } else {
          req.body = {};
        }

        res.status = (code: number) => {
          res.statusCode = code;
          return res;
        };
        res.json = (data: any) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(data));
          return res;
        };

        // @ts-expect-error dynamic import of JS serverless handler
        const mod = await import('./api/adm.js');
        await mod.default(req, res);
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: false, error: err?.message || 'Internal error' }));
      }
    });
  };

  return {
    name: 'local-api-adm',
    configureServer(server: any) {
      attach(server.middlewares);
    },
    configurePreviewServer(server: any) {
      attach(server.middlewares);
    }
  };
}

export default defineConfig({
  plugins: [react(), localApiMiddleware()]
});
