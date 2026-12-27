// jsdom has no Cache API: this keeps the parts of it the app and its service worker use.
type Key = string | { url: string };

export function fakeCaches(origin = window.location.origin) {
  const stores = new Map<string, Map<string, Response>>();
  const address = (key: Key) => new URL(typeof key === 'string' ? key : key.url, origin).href;
  return {
    stores,
    async open(name: string) {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        match: async (key: Key) => store.get(address(key))?.clone(),
        put: async (key: Key, response: Response) => { store.set(address(key), response); },
        delete: async (key: Key) => store.delete(address(key)),
        keys: async () => [...store.keys()].map(url => ({ url })),
        addAll: async (requests: Key[]) => requests.forEach(request => store.set(address(request), new Response('precached'))),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
}
