import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';

/**
 * Três páginas (missões, caso e professor). No computador ("npm run dev"), a função do servidor (api/app.js)
 * roda dentro do próprio Vite, ligada aos emuladores do Firebase; na Vercel ela vira uma função de verdade.
 */
export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    build: {
      rollupOptions: {
        input: { index: resolve('index.html'), caso: resolve('caso.html'), professor: resolve('professor.html'), resultados: resolve('resultados.html'),
          questionario: resolve('questionario.html'), questResultados: resolve('quest-resultados.html'),
          tda: resolve('tda.html'), tdaResultados: resolve('tda-resultados.html'), recuperacao: resolve('recuperacao.html'), teste: resolve('teste.html'), manual: resolve('manual.html') },
      },
    },
    plugins: [{
      name: 'api-no-computador',
      configureServer(server) {
        server.middlewares.use('/api/app', async (req, res) => {
          let corpo = '';
          for await (const parte of req) corpo += parte;
          req.body = corpo ? JSON.parse(corpo) : {};
          const resp = {
            status(c) { res.statusCode = c; return resp; },
            setHeader(k, v) { res.setHeader(k, v); return resp; },
            json(o) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); return resp; },
          };
          const { default: handler } = await server.ssrLoadModule('/api/app.js');
          await handler(req, resp);
        });
      },
    }],
  };
});
