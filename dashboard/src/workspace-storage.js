import { decodeWorkspace } from "./workspace-file.js";

const WORKSPACE_KEY = "uao.public.workspace";

export class WorkspaceStorage {
  constructor(browser, report) {
    this.browser = browser;
    this.report = report;
    this.check = event => {
      if (event.key != null && event.key !== WORKSPACE_KEY) return;
      try {
        if (this.storage.getItem(WORKSPACE_KEY) !== this.base) this.conflict();
      } catch {
        this.report("Save failed", "Storage unavailable. Export before leaving.");
      }
    };
  }

  load(options) {
    try {
      this.storage = this.browser.localStorage;
      this.base = this.storage.getItem(WORKSPACE_KEY);
      this.browser.addEventListener?.("storage", this.check);
      this.browser.addEventListener?.("pageshow", this.check);
      this.locks = this.browser.navigator?.locks;
    } catch {
      this.report("Unsaved", "Storage unavailable. Export before leaving.");
      return;
    }
    try {
      let candidate;
      if (this.base !== null) {
        const separator = this.base.indexOf("\n");
        const revision = this.base.slice(0, separator);
        if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(revision)) {
          throw new Error("Invalid local record.");
        }
        this.saved = this.base.slice(separator + 1);
        candidate = decodeWorkspace(this.saved, options);
        this.latest = this.saved;
      }
      if (!this.locks) this.report("Unsaved", "Safe saving requires Web Locks. Use HTTPS or loopback and export before leaving.");
      else if (candidate) this.report("Saved", "Restored from this browser.");
      else this.report("", "Changes save automatically in this browser.");
      return candidate;
    } catch (error) {
      this.blocked = true;
      this.report("Restore failed", error.message + " Saved data untouched. Import or reset to replace it.");
    }
  }

  conflict() {
    this.stale = true;
    this.report("Conflict", "Another tab changed this workspace. Export your changes, then reload.");
  }

  async save(raw, replace = false) {
    if (!this.locks || this.stale) return;
    if (replace) this.blocked = false;
    if (this.blocked) return;
    if (raw === this.latest) return;
    this.latest = raw;
    const ticket = {};
    this.ticket = ticket;
    this.report("Unsaved", "Saving in this browser…");
    try {
      await this.locks.request(WORKSPACE_KEY, () => {
        if (ticket !== this.ticket || this.stale) return;
        if (this.storage.getItem(WORKSPACE_KEY) !== this.base) return this.conflict();
        if (raw !== this.saved) {
          const record = this.browser.crypto.randomUUID() + "\n" + raw;
          this.storage.setItem(WORKSPACE_KEY, record);
          this.base = record;
          this.saved = raw;
        }
        this.report("Saved", "Saved in this browser.");
      });
    } catch {
      if (ticket === this.ticket) {
        this.latest = undefined;
        this.report("Save failed", "Check storage permissions or free space. Export before leaving. The next edit retries.");
      }
    }
  }

  unsaved(reason) {
    this.ticket = null;
    this.latest = undefined;
    this.report("Unsaved", reason);
  }

  dispose() {
    this.browser?.removeEventListener?.("storage", this.check);
    this.browser?.removeEventListener?.("pageshow", this.check);
  }
}
