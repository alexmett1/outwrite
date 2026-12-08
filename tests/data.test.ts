import { describe, expect, it } from "vitest";
import { csvCell, parseBackup, prospectsToCsv, serializeBackup } from "@/lib/backup";
import type { Prospect } from "@/lib/types";
import { normalizeWebsite, safeExternalUrl, validateProspect, validateSample } from "@/lib/validation";
import { createEmptyWorkspace } from "@/lib/workspace-schema";

const prospectInput = {
  name: "  Ana Ruiz ",
  title: "VP Sales",
  company: "Acme",
  website: "acme.com",
  researchNotes: "",
  painPoints: "",
  status: "new" as const,
};

describe("validation", () => {
  it("normalises websites and rejects implausible ones", () => {
    expect(normalizeWebsite("acme.com")).toBe("https://acme.com");
    expect(normalizeWebsite("http://www.acme.com/about/")).toBe("http://www.acme.com/about");
    expect(normalizeWebsite("")).toBe("");
    expect(normalizeWebsite("not a site")).toBeNull();
    expect(normalizeWebsite("localhost")).toBeNull();
  });

  it("only allows http(s) links to be rendered", () => {
    expect(safeExternalUrl("https://acme.com")).toBe("https://acme.com/");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,hi")).toBeNull();
  });

  it("trims prospect fields and requires a name", () => {
    const ok = validateProspect(prospectInput);
    expect(ok).toEqual({
      ok: true,
      value: { ...prospectInput, name: "Ana Ruiz", website: "https://acme.com" },
    });
    const bad = validateProspect({ ...prospectInput, name: " ", website: "nope nope" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.name).toBeDefined();
      expect(bad.errors.website).toBeDefined();
    }
  });

  it("enforces sample length limits", () => {
    expect(validateSample({ title: "", content: "" }).ok).toBe(false);
    expect(validateSample({ title: "", content: "x".repeat(6001) }).ok).toBe(false);
    expect(validateSample({ title: " T ", content: " Hello " })).toEqual({
      ok: true,
      value: { title: "T", content: "Hello" },
    });
  });
});

describe("backup", () => {
  it("round-trips a workspace through serialize/parse", () => {
    const ws = createEmptyWorkspace();
    ws.settings.companyName = "Northwind";
    const parsed = parseBackup(serializeBackup(ws));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.workspace).toEqual(ws);
      expect(parsed.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    }
  });

  it("accepts a bare workspace object", () => {
    expect(parseBackup(JSON.stringify(createEmptyWorkspace())).ok).toBe(true);
  });

  it("rejects invalid JSON, other apps and unknown versions", () => {
    expect(parseBackup("{")).toMatchObject({ ok: false });
    expect(parseBackup(JSON.stringify({ app: "other", workspace: { version: 1 } }))).toMatchObject({
      ok: false,
    });
    expect(parseBackup(JSON.stringify({ version: 9 }))).toMatchObject({ ok: false });
  });
});

describe("CSV export", () => {
  it("neutralises spreadsheet formulas", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("-2")).toBe("'-2");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("plain")).toBe("plain");
  });

  it("quotes commas, quotes and newlines", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("line1\nline2")).toBe('"line1\nline2"');
  });

  it("writes a BOM, header and CRLF rows", () => {
    const p: Prospect = {
      id: "p",
      name: "Ana",
      title: "",
      company: "Acme, Inc.",
      website: "",
      researchNotes: "",
      painPoints: "",
      status: "replied",
      createdAt: "c",
      updatedAt: "u",
    };
    const csv = prospectsToCsv([p]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe("Name,Title,Company,Website,Status,Research notes,Pain points,Created,Updated");
    expect(lines[1]).toBe('Ana,,"Acme, Inc.",,Replied,,,c,u');
  });
});
