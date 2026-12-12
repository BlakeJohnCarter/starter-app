import { describe, expect, it } from "vitest";
import { ATTACHMENT_MAX_BYTES, attachmentFileSchema, attachmentPath, parseAttachmentPath, safeFileName } from "./attachments.ts";

const ws = "11111111-1111-4111-8111-111111111111";
const note = "22222222-2222-4222-8222-222222222222";
const id = "33333333-3333-4333-8333-333333333333";

describe("attachmentPath", () => {
  it("is <workspace>/<note>/<id>-<safe name>, so access can be decided from the path alone", () => {
    expect(attachmentPath(ws, note, id, "My Photo (1).JPG")).toBe(`${ws}/${note}/${id}-my-photo-1-.jpg`);
  });
  it("round-trips through parseAttachmentPath", () => {
    expect(parseAttachmentPath(attachmentPath(ws, note, id, "a.pdf"))).toEqual({ workspaceId: ws, noteId: note });
  });
  it("rejects paths that do not start with two uuids", () => {
    expect(parseAttachmentPath("legacy/file.jpg")).toBeNull();
    expect(parseAttachmentPath(`${ws}/../${note}/x`)).toBeNull();
  });
});

describe("safeFileName", () => {
  it("strips path separators and anything that is not a plain character", () => {
    expect(safeFileName("../../etc/passwd")).toBe("etc-passwd");
    expect(safeFileName("résumé.pdf")).toBe("r-sum-.pdf");
  });
  it("never returns an empty name", () => {
    expect(safeFileName("???")).toBe("file");
  });
});

describe("attachmentFileSchema", () => {
  it("accepts allowed types up to the size limit", () => {
    expect(attachmentFileSchema.safeParse({ name: "a.png", type: "image/png", size: 10 }).success).toBe(true);
  });
  it("rejects other types and oversize files", () => {
    expect(attachmentFileSchema.safeParse({ name: "a.exe", type: "application/x-msdownload", size: 10 }).success).toBe(false);
    expect(attachmentFileSchema.safeParse({ name: "a.png", type: "image/png", size: ATTACHMENT_MAX_BYTES + 1 }).success).toBe(false);
  });
});
