"use client";

import { useDocumentInfo, useFormModified } from "@payloadcms/ui";
import { useCallback, useEffect, useState } from "react";

type Issue = {
  code: string;
  severity: "blocker" | "warning";
  path: string;
  messageKey: string;
};

type MediaItem = {
  key: string;
  role: string;
  mediaId: string;
  label: string;
  revision: string;
  protectionStatus: string;
  thumbnailUrl: string | null;
  decision: "pending" | "approved" | "rejected";
  issues: string[];
};

type ReadinessResponse = {
  report: {
    ready: boolean;
    revision: string;
    issues: Issue[];
  };
  media: MediaItem[];
};

const buttonStyle: React.CSSProperties = {
  border: "1px solid var(--theme-elevation-200)",
  borderRadius: 4,
  background: "var(--theme-elevation-50)",
  color: "inherit",
  cursor: "pointer",
  fontSize: 12,
  minHeight: 32,
  padding: "5px 9px",
};

const muted: React.CSSProperties = {
  color: "var(--theme-elevation-500)",
  fontSize: 12,
  lineHeight: 1.5,
};

export const StudioPanel = () => {
  const { data } = useDocumentInfo();
  const modified = useFormModified();
  const id =
    typeof data?.id === "string" || typeof data?.id === "number"
      ? String(data.id)
      : null;
  const revision = typeof data?.updatedAt === "string" ? data.updatedAt : "";
  const [state, setState] = useState<ReadinessResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/lookbooks/${id}/readiness`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Could not load Studio readiness");
      setState((await response.json()) as ReadinessResponse);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not load Studio readiness"
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id && !modified) void refresh();
  }, [id, revision, modified, refresh]);

  const review = async (item: MediaItem, decision: "approved" | "rejected") => {
    if (!id || modified) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/lookbooks/${id}/review`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: item.role,
          mediaId: item.mediaId,
          decision,
        }),
      });
      if (!response.ok) throw new Error("Review was not saved");
      await refresh();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Review was not saved"
      );
    } finally {
      setBusy(false);
    }
  };

  const duplicate = async () => {
    if (!id || modified) return;
    const title = window.prompt("New lookbook title");
    if (!title) return;
    const slug = window.prompt("New unique slug (lowercase, hyphenated)");
    if (!slug) return;

    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/lookbooks/duplicate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceId: id,
          sourceRevision: revision || undefined,
          title,
          slug,
        }),
      });
      const result = (await response.json()) as { id?: string; error?: string };
      if (!response.ok || !result.id) {
        throw new Error(result.error ?? "Duplicate failed");
      }
      window.location.assign(`/admin/collections/lookbooks/${result.id}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Duplicate failed");
      setBusy(false);
    }
  };

  if (!id) {
    return <p style={muted}>Save this draft to open Studio review tools.</p>;
  }

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div>
        <strong style={{ fontSize: 13 }}>Lookbook Studio</strong>
        <p style={muted}>
          Review exact media revisions, check readiness, then publish with the
          native Payload action.
        </p>
      </div>

      {modified ? (
        <p style={muted}>Save your changes before reviewing or duplicating.</p>
      ) : null}
      {message ? (
        <p style={{ ...muted, color: "var(--theme-error-500)" }}>{message}</p>
      ) : null}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <button
          type="button"
          style={buttonStyle}
          onClick={() => void refresh()}
          disabled={loading || modified}
        >
          {loading ? "Checking…" : "Check readiness"}
        </button>
        <button
          type="button"
          style={buttonStyle}
          onClick={() => void duplicate()}
          disabled={busy || modified}
        >
          Duplicate draft
        </button>
      </div>

      {state ? (
        <div style={{ display: "grid", gap: 8 }}>
          <p
            style={{
              ...muted,
              color: state.report.ready
                ? "var(--theme-success-500)"
                : "var(--theme-error-500)",
            }}
          >
            {state.report.ready
              ? "Ready to publish."
              : `${state.report.issues.filter((entry) => entry.severity === "blocker").length} blocker(s) must be resolved.`}
          </p>
          {state.report.issues.length > 0 ? (
            <ul style={{ ...muted, margin: 0, paddingLeft: 16 }}>
              {state.report.issues.map((entry, index) => (
                <li key={`${entry.code}-${entry.path}-${index}`}>
                  {entry.code} — {entry.path}
                </li>
              ))}
            </ul>
          ) : null}

          <div style={{ display: "grid", gap: 8 }}>
            {state.media.map((item) => (
              <div
                key={item.key}
                style={{
                  border: "1px solid var(--theme-elevation-150)",
                  borderRadius: 4,
                  display: "grid",
                  gap: 6,
                  padding: 8,
                }}
              >
                <div style={{ display: "flex", gap: 8 }}>
                  {item.thumbnailUrl ? (
                    // Admin-only review thumbnail. The source is the protected
                    // public derivative or an authenticated preview, never the
                    // private original.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.thumbnailUrl}
                      alt=""
                      width={42}
                      height={56}
                      style={{ height: 56, objectFit: "contain", width: 42 }}
                    />
                  ) : null}
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 12, margin: 0 }}>{item.label}</p>
                    <p style={muted}>
                      {item.protectionStatus} · {item.decision}
                    </p>
                  </div>
                </div>
                {item.issues.length > 0 ? (
                  <p style={muted}>{item.issues.join(", ")}</p>
                ) : null}
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    style={buttonStyle}
                    disabled={busy || modified}
                    onClick={() => void review(item, "approved")}
                  >
                    Approve revision
                  </button>
                  <button
                    type="button"
                    style={buttonStyle}
                    disabled={busy || modified}
                    onClick={() => void review(item, "rejected")}
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default StudioPanel;
