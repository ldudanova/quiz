import type { IncomingMessage } from 'node:http';
import type { Plugin } from 'vite';
import { createDb, DEMO_USER, rpc } from './db.ts';

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
}

/** Заменяет Supabase в режиме npm run demo: функции базы и вход без пароля */
export function demoServer(): Plugin {
  return {
    name: 'quiz-demo-server',
    async configureServer(server) {
      const db = await createDb();
      server.middlewares.use('/demo-api/', async (req, res) => {
        res.setHeader('content-type', 'application/json');
        try {
          const args = await readBody(req);
          // объекты и массивы база ждёт как JSON-текст
          for (const [k, v] of Object.entries(args)) if (v !== null && typeof v === 'object') args[k] = JSON.stringify(v);
          const uid = req.headers['x-demo-host'] === '1' ? DEMO_USER : null;
          const result = await rpc(db, req.url!.replace(/^\//, ''), args, uid);
          res.end(JSON.stringify(result ?? null));
        } catch (e) {
          res.statusCode = 400;
          res.end(JSON.stringify({ message: (e as Error).message }));
        }
      });
    },
  };
}
