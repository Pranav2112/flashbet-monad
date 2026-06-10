"use client";

import { useEffect, useState } from "react";
import { signIn, signOut, useSession } from "next-auth/react";

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

interface ProviderFlags {
  google: boolean;
  apple: boolean;
  email: boolean;
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  borderRadius: 6,
  border: "1px solid rgba(255,255,255,0.08)",
  background: "rgba(255,255,255,0.03)",
  color: "#ccc",
  fontSize: 11,
  outline: "none",
};

const oauthBtnStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 12px",
  borderRadius: 8,
  border: "1px solid rgba(255,255,255,0.07)",
  background: "linear-gradient(180deg, #1a1a1a 0%, #121212 45%, #0c0c0c 100%)",
  color: "#b0b0b0",
  fontSize: 11,
  fontWeight: 500,
  letterSpacing: "0.04em",
  cursor: "pointer",
  boxShadow:
    "0 1px 0 rgba(255,255,255,0.07) inset, 0 -1px 0 rgba(0,0,0,0.4) inset, 0 2px 0 #0a0a0a",
};

export function ProfileModal({ open, onClose }: ProfileModalProps) {
  const { data: session, status, update } = useSession();
  const [providers, setProviders] = useState<ProviderFlags>({
    google: false,
    apple: false,
    email: true,
  });
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch("/api/auth/providers")
      .then((r) => r.json())
      .then(setProviders)
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open || !session?.user) return;
    setDisplayName(session.user.name ?? "");
    fetch("/api/profile")
      .then((r) => r.json())
      .then((data) => {
        if (data.name) setDisplayName(data.name);
      })
      .catch(() => {});
  }, [open, session]);

  if (!open) return null;

  async function handleEmailAuth(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (mode === "signup") {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, name }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? "Could not create account");
          return;
        }
      }

      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError(
          mode === "signup"
            ? "Account created but sign-in failed"
            : "Invalid email or password"
        );
        return;
      }

      setEmail("");
      setPassword("");
      setName("");
    } catch {
      setError("Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: displayName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not update profile");
        return;
      }
      await update({ name: data.name });
    } catch {
      setError("Could not update profile");
    } finally {
      setLoading(false);
    }
  }

  function handleOAuth(provider: "google" | "apple") {
    signIn(provider, { callbackUrl: "/" });
  }

  const initial =
    session?.user?.name?.[0]?.toUpperCase() ??
    session?.user?.email?.[0]?.toUpperCase() ??
    "G";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0,0,0,0.7)",
        backdropFilter: "blur(4px)",
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 300,
          maxWidth: "90vw",
          borderRadius: 12,
          border: "1px solid rgba(255,255,255,0.08)",
          background: "linear-gradient(180deg, #111 0%, #0a0a0a 100%)",
          boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
          padding: "20px 18px",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 16,
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: 13,
              fontWeight: 600,
              color: "#e8e8e8",
              letterSpacing: "0.04em",
            }}
          >
            Profile
          </h3>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: "#666",
              cursor: "pointer",
              fontSize: 18,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        {status === "loading" ? (
          <p style={{ margin: 0, fontSize: 11, color: "#666" }}>Loading…</p>
        ) : session?.user ? (
          <form onSubmit={handleSaveProfile}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  background: "linear-gradient(180deg, #222 0%, #111 100%)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "#ff8c32",
                }}
              >
                {initial}
              </div>
              <div>
                <p style={{ margin: 0, fontSize: 11, color: "#aaa" }}>
                  {session.user.email}
                </p>
              </div>
            </div>

            <label style={{ display: "block", marginBottom: 12 }}>
              <span style={{ fontSize: 10, color: "#666", letterSpacing: "0.06em" }}>
                DISPLAY NAME
              </span>
              <input
                style={{ ...inputStyle, marginTop: 6 }}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>

            {error && (
              <p style={{ margin: "0 0 10px", fontSize: 10, color: "#ff6b4a" }}>{error}</p>
            )}

            <button type="submit" disabled={loading} style={oauthBtnStyle}>
              {loading ? "Saving…" : "Save profile"}
            </button>

            <button
              type="button"
              onClick={() => signOut()}
              style={{ ...oauthBtnStyle, marginTop: 8, color: "#888" }}
            >
              Sign out
            </button>
          </form>
        ) : (
          <>
            <p style={{ margin: "0 0 14px", fontSize: 11, color: "#666", lineHeight: 1.5 }}>
              Connect with Google, Apple, or email to set up your profile.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
              {providers.google && (
                <button type="button" style={oauthBtnStyle} onClick={() => handleOAuth("google")}>
                  Continue with Google
                </button>
              )}
              {providers.apple && (
                <button type="button" style={oauthBtnStyle} onClick={() => handleOAuth("apple")}>
                  Continue with Apple
                </button>
              )}
              {!providers.google && !providers.apple && (
                <p style={{ margin: 0, fontSize: 10, color: "#555" }}>
                  Google & Apple — add API keys in .env.local to enable
                </p>
              )}
            </div>

            <div style={{ display: "flex", gap: 8, marginBottom: 12, fontSize: 10 }}>
              <button
                type="button"
                onClick={() => setMode("signin")}
                style={{
                  flex: 1,
                  padding: "6px 0",
                  border: "none",
                  background: "none",
                  color: mode === "signin" ? "#ff8c32" : "#555",
                  cursor: "pointer",
                  borderBottom:
                    mode === "signin"
                      ? "1px solid rgba(255,140,50,0.4)"
                      : "1px solid transparent",
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => setMode("signup")}
                style={{
                  flex: 1,
                  padding: "6px 0",
                  border: "none",
                  background: "none",
                  color: mode === "signup" ? "#ff8c32" : "#555",
                  cursor: "pointer",
                  borderBottom:
                    mode === "signup"
                      ? "1px solid rgba(255,140,50,0.4)"
                      : "1px solid transparent",
                }}
              >
                Sign up
              </button>
            </div>

            <form onSubmit={handleEmailAuth}>
              {mode === "signup" && (
                <label style={{ display: "block", marginBottom: 10 }}>
                  <span style={{ fontSize: 10, color: "#666", letterSpacing: "0.06em" }}>
                    NAME
                  </span>
                  <input
                    style={{ ...inputStyle, marginTop: 6 }}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                  />
                </label>
              )}
              <label style={{ display: "block", marginBottom: 10 }}>
                <span style={{ fontSize: 10, color: "#666", letterSpacing: "0.06em" }}>
                  EMAIL
                </span>
                <input
                  style={{ ...inputStyle, marginTop: 6 }}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>
              <label style={{ display: "block", marginBottom: 12 }}>
                <span style={{ fontSize: 10, color: "#666", letterSpacing: "0.06em" }}>
                  PASSWORD
                </span>
                <input
                  style={{ ...inputStyle, marginTop: 6 }}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </label>

              {error && (
                <p style={{ margin: "0 0 10px", fontSize: 10, color: "#ff6b4a" }}>{error}</p>
              )}

              <button type="submit" disabled={loading} style={oauthBtnStyle}>
                {loading
                  ? "Please wait…"
                  : mode === "signup"
                    ? "Create account"
                    : "Sign in with email"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
