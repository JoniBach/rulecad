// The workspace a call runs in, in a browser, where '#async-hooks' leads (package.json "imports"; Node's own
// node:async_hooks everywhere else). A browser has no AsyncLocalStorage, which follows a call through each of its
// awaits: here the store is set for the call and kept until what it gives back has settled. That holds for one call at
// a time, as a page works on one workspace at once; two calls in two workspaces run side by side would each see
// whichever was set last, so a page that opens two works in one, then the other (host.mjs's inScope).
export class AsyncLocalStorage {
  #store = undefined;
  getStore() {
    return this.#store;
  }
  run(store, fn, ...args) {
    const before = this.#store;
    this.#store = store;
    let out;
    try {
      out = fn(...args);
    } catch (e) {
      this.#store = before;
      throw e;
    }
    if (out && typeof out.then === 'function')
      return out.finally(() => {
        this.#store = before;
      });
    this.#store = before;
    return out;
  }
}
export default { AsyncLocalStorage };
