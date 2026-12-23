// @ts-check

/**
 * Lets the local site talk to the live chatbot, in `astro dev` only.
 *
 * Added from a hook and not under `vite.server` in the config, because
 * `astro preview` would take over a proxy set there. Only POST /api/chat goes
 * through: the view counter must not count visits to a local copy.
 *
 * @returns {import('astro').AstroIntegration}
 */
export default function devChat() {
  return {
    name: 'dev-chat',
    hooks: {
      'astro:config:setup': ({ command, config, updateConfig }) => {
        if (command !== 'dev' || !config.site) return;
        updateConfig({
          vite: {
            server: {
              proxy: {
                '^/api/': {
                  target: new URL(config.site).origin,
                  changeOrigin: true,
                  secure: true,
                  // false answers 404 here instead of passing the request on.
                  bypass: (req) =>
                    req.method === 'POST' && req.url === '/api/chat' ? undefined : false,
                },
              },
            },
          },
        });
      },
    },
  };
}
