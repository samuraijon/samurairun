/**
 * Static host for the paper. Every request is served from the built assets;
 * the paper routes on the hash, so no server-side routing is needed.
 */
export default {
  async fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
};
