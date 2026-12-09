import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearComposerSession,
  loadComposerSession,
  parseComposerSession,
  saveComposerSession,
} from "@/lib/composer-session";
import {
  EXAMPLE_PROSPECT_ID,
  exampleComposerSession,
  exampleProfile,
  exampleProspects,
} from "@/lib/demo/example-data";
import { loadWorkspace, saveWorkspace, STORAGE_KEY } from "@/lib/storage";
import { createEmptyWorkspace, parseWorkspace } from "@/lib/workspace-schema";

class MemoryStorage {
  data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

function stubBrowser(storage: Partial<MemoryStorage> = new MemoryStorage()) {
  vi.stubGlobal("window", { localStorage: storage });
  return storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("parseWorkspace", () => {
  it("rejects non-objects and unknown versions", () => {
    expect(parseWorkspace(null)).toBeNull();
    expect(parseWorkspace([])).toBeNull();
    expect(parseWorkspace({ version: 2 })).toBeNull();
  });

  it("fills defaults for missing collections and settings", () => {
    expect(parseWorkspace({ version: 1 })).toEqual(createEmptyWorkspace());
  });

  it("drops malformed and duplicate records but keeps valid ones", () => {
    const ws = parseWorkspace({
      version: 1,
      prospects: [
        { id: "a", name: "Ana", status: "bogus" },
        { id: "a", name: "Duplicate" },
        { name: "No id" },
        "not an object",
      ],
      drafts: [{ id: "d", body: "Hi", messageType: "fax", prospectId: 7 }],
      settings: { demoMode: "yes", defaultMessageType: "linkedin" },
    });
    expect(ws?.prospects).toHaveLength(1);
    expect(ws?.prospects[0]).toMatchObject({ id: "a", name: "Ana", status: "new", company: "" });
    expect(ws?.drafts[0]).toMatchObject({ messageType: "cold_email", prospectId: null });
    expect(ws?.settings.demoMode).toBe(false);
    expect(ws?.settings.defaultMessageType).toBe("linkedin");
  });

  it("round-trips a workspace unchanged", () => {
    const ws = createEmptyWorkspace();
    ws.prospects.push({
      id: "p1",
      name: "Ana Ruiz",
      title: "VP Sales",
      company: "Acme",
      website: "https://acme.com",
      researchNotes: "Hiring SDRs",
      painPoints: "Ramp time",
      status: "contacted",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    });
    expect(parseWorkspace(JSON.parse(JSON.stringify(ws)))).toEqual(ws);
  });
});

describe("storage", () => {
  it("is a safe no-op on the server", () => {
    expect(loadWorkspace().status).toBe("unavailable");
    expect(saveWorkspace(createEmptyWorkspace()).ok).toBe(false);
  });

  it("reports empty, then loads what was saved", () => {
    stubBrowser();
    expect(loadWorkspace().status).toBe("empty");
    const ws = createEmptyWorkspace();
    ws.settings.senderName = "Sam";
    expect(saveWorkspace(ws)).toEqual({ ok: true });
    const loaded = loadWorkspace();
    expect(loaded.status).toBe("loaded");
    expect(loaded.workspace.settings.senderName).toBe("Sam");
  });

  it("preserves corrupt data under a backup key instead of discarding it", () => {
    const storage = stubBrowser() as MemoryStorage;
    storage.setItem(STORAGE_KEY, "{not json");
    const result = loadWorkspace();
    expect(result.status).toBe("recovered");
    expect(result.workspace).toEqual(createEmptyWorkspace());
    expect(storage.getItem("outwrite:workspace:corrupt")).toBe("{not json");
  });

  it("handles storage that throws (privacy modes)", () => {
    stubBrowser({
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    });
    expect(loadWorkspace().status).toBe("unavailable");
    const saved = saveWorkspace(createEmptyWorkspace());
    expect(saved.ok).toBe(false);
  });

  it("explains a full quota", () => {
    stubBrowser({
      getItem: () => null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    });
    const saved = saveWorkspace(createEmptyWorkspace());
    expect(saved).toMatchObject({ ok: false, reason: expect.stringMatching(/full/) });
  });
});

describe("composer session", () => {
  const draft = {
    subject: "Idea",
    body: "Hi Dana",
    personalization: ["note", 3],
    generated: { subject: "Idea", body: "Hi Dana" },
    demo: true,
    context: { prospectId: "p1", messageType: "linkedin", objective: "Call" },
  };

  it("restores a valid session and cleans list items", () => {
    const parsed = parseComposerSession({
      prospectId: "p1",
      messageType: "follow_up",
      voice: "samples",
      objective: "Call",
      previousMessage: "Earlier note",
      savedId: "d1",
      draft,
    });
    expect(parsed).toMatchObject({ messageType: "follow_up", voice: "samples", savedId: "d1" });
    expect(parsed?.draft?.personalization).toEqual(["note"]);
  });

  it("rejects junk and drops a draft without valid context", () => {
    expect(parseComposerSession("x")).toBeNull();
    expect(parseComposerSession({ messageType: "fax" })).toBeNull();
    const parsed = parseComposerSession({
      messageType: "cold_email",
      draft: { ...draft, context: { prospectId: 1, messageType: "cold_email" } },
    });
    expect(parsed?.draft).toBeNull();
    expect(parsed?.voice).toBe("profile");
  });

  it("round-trips through sessionStorage", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("window", { sessionStorage: storage });
    saveComposerSession({
      prospectId: "p1",
      messageType: "cold_email",
      voice: "profile",
      objective: "Call",
      previousMessage: "",
      savedId: null,
      draft: null,
    });
    expect(loadComposerSession()?.objective).toBe("Call");
    clearComposerSession();
    expect(loadComposerSession()).toBeNull();
  });
});

describe("sample data for reviewers", () => {
  const now = "2026-01-01T00:00:00.000Z";

  it("builds an approved heuristic profile that survives workspace validation", () => {
    const profile = exampleProfile(now);
    expect(profile).toMatchObject({ approved: true, source: "heuristic" });
    const parsed = parseWorkspace({ ...createEmptyWorkspace(), profile });
    expect(parsed?.profile).toEqual(profile);
  });

  it("prefills the Composer for an example prospect that exists", () => {
    const session = exampleComposerSession();
    expect(exampleProspects(now).some((p) => p.id === EXAMPLE_PROSPECT_ID)).toBe(true);
    expect(parseComposerSession(session)).toEqual(session);
    expect(session.objective.length).toBeGreaterThan(0);
    expect(session.draft).toBeNull();
  });
});
