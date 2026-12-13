import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NoteCard } from "./NoteCard";

const note = {
  id: "1", workspace_id: "w", title: "Title", body: "Body", created_by: "u",
  created_at: "2026-01-01", updated_at: "2026-01-01",
};

describe("NoteCard", () => {
  it("shows no controls when the role may not edit or delete", () => {
    render(<NoteCard note={note} canEdit={false} canDelete={false} onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("shows Edit and Delete when allowed", () => {
    render(<NoteCard note={note} canEdit canDelete onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });
});

describe("NoteCard footer slot", () => {
  it("renders content another feature passes in (attachments live there)", () => {
    render(<NoteCard note={note} canEdit={false} canDelete={false} onEdit={vi.fn()} onDelete={vi.fn()} footer={<p>files here</p>} />);
    expect(screen.getByText("files here")).toBeInTheDocument();
  });
});
