import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  backendApi,
  getAuthToken,
  getSavedServerUrl,
  isAuthError,
  probeServer,
  setAuthToken,
  setSavedServerUrl,
  type AuthPayload,
  type KeyStatusMap,
  type RegisterResult,
  type ServerUser,
} from "./backend";
import { uid, type ServerInfo, type Session, type Settings } from "./types";

const PROFILE_KEY = "fp-profile-v1";
const CLIENT_KEY = "fp-google-client-v1";
const BACKUP_NAME = "first-principles-backup.json";
const SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const GSI_SRC = "https://accounts.google.com/gsi/client";

export interface Profile {
  kind: "server" | "google" | "local";
  name: string;
  email?: string;
  picture?: string;
  sub?: string;
}

export interface Backup {
  app: "first-principles";
  at: string;
  device: string;
  payload: unknown;
}

type GsiCredential = { credential: string };
type GsiTokenResponse = { access_token: string; expires_in: number };

declare global {
  interface Window {
    google?: any;
  }
}

function decodeJwt(idToken: string): any | null {
  try {
    const part = idToken.split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const json = decodeURIComponent(
      atob(b64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    );
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function loadGsi(): Promise<any> {
  if (window.google?.accounts) return Promise.resolve(window.google);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(window.google));
      existing.addEventListener("error", () => reject(new Error("Google's script was blocked")));
      return;
    }
    const s = document.createElement("script");
    s.src = GSI_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve(window.google);
    s.onerror = () => reject(new Error("Couldn't reach accounts.google.com"));
    document.head.appendChild(s);
  });
}

interface Auth {
  /* Fullstack server state */
  serverUrl: string;
  serverInfo: ServerInfo | null;
  checkingServer: boolean;
  serverUser: ServerUser | null;
  keyStatus: KeyStatusMap;
  /** True when backend is connected AND user is signed in to it */
  fullstackActive: boolean;

  /* Unified profile */
  profile: Profile | null;
  clientId: string;
  connected: boolean;
  syncing: boolean;
  lastSync: string | null;
  notice: string | null;

  /* Server connection & auth */
  connectServerUrl: (url: string) => Promise<ServerInfo | null>;
  registerServer: (args: { email: string; password: string; name: string; workspace?: { sessions: Session[]; settings: Settings } }) => Promise<RegisterResult>;
  loginServer: (args: { email: string; password: string }) => Promise<AuthPayload>;
  startGoogleServerFlow: () => Promise<void>;
  refreshServerUser: () => Promise<AuthPayload | null>;
  setKeyStatus: (pid: string, st: { masked: string; updatedAt: number } | null) => void;
  onHydrateFromServer: (cb: (payload: AuthPayload) => void) => () => void;

  /* Browser local / Google Drive fallback */
  saveClientId: (id: string) => void;
  signInLocal: (name: string) => void;
  signInGoogle: (container: HTMLElement) => Promise<void>;
  connectDrive: () => Promise<boolean>;
  backup: (payload: unknown) => Promise<void>;
  restore: () => Promise<Backup | null>;
  signOut: () => void;
  clearNotice: () => void;
}

const Ctx = createContext<Auth | null>(null);

export const useAuth = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside provider");
  return v;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [serverUrl, setServerUrl] = useState<string>(() => getSavedServerUrl());
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);
  const [checkingServer, setCheckingServer] = useState<boolean>(true);
  const [serverUser, setServerUser] = useState<ServerUser | null>(null);
  const [keyStatus, setKeyStatusState] = useState<KeyStatusMap>({});

  const [localProfile, setLocalProfile] = useState<Profile | null>(() => {
    try {
      const r = localStorage.getItem(PROFILE_KEY);
      return r ? JSON.parse(r) : null;
    } catch {
      return null;
    }
  });
  const [clientId, setClientId] = useState(() => localStorage.getItem(CLIENT_KEY) ?? "");
  const [token, setToken] = useState<{ access: string; expires: number } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(() => localStorage.getItem("fp-lastsync") ?? null);
  const [notice, setNotice] = useState<string | null>(null);

  const tokenRef = useRef(token);
  tokenRef.current = token;

  const hydrateListeners = useRef(new Set<(p: AuthPayload) => void>());
  const emitHydrate = useCallback((p: AuthPayload) => {
    for (const fn of hydrateListeners.current) fn(p);
  }, []);
  const onHydrateFromServer = useCallback((cb: (p: AuthPayload) => void) => {
    hydrateListeners.current.add(cb);
    return () => {
      hydrateListeners.current.delete(cb);
    };
  }, []);

  const connectServerUrl = useCallback(
    async (url: string): Promise<ServerInfo | null> => {
      const clean = url.trim().replace(/\/+$/, "");
      setCheckingServer(true);
      setSavedServerUrl(clean);
      setServerUrl(clean);
      try {
        const info = await probeServer(clean);
        setServerInfo(info);
        if (info && getAuthToken()) {
          try {
            const me = await backendApi.me(clean);
            setServerUser(me.user);
            setKeyStatusState(me.keyStatus || {});
            emitHydrate(me);
          } catch (error) {
            if (isAuthError(error)) {
              setAuthToken("");
              setServerUser(null);
              setNotice("Your session expired. Please sign in again.");
            } else {
              // Keep the saved session during a temporary network or server error.
              setNotice("Could not refresh your account. Your saved session was kept.");
            }
          }
        } else if (!info) {
          setServerUser(null);
        }
        return info;
      } finally {
        setCheckingServer(false);
      }
    },
    [emitHydrate],
  );

  // Initial server probe on mount (picks up #fp_token from OAuth redirect first!)
  useEffect(() => {
    getAuthToken();
    void connectServerUrl(getSavedServerUrl());
  }, [connectServerUrl]);

  useEffect(() => {
    if (localProfile) localStorage.setItem(PROFILE_KEY, JSON.stringify(localProfile));
    else localStorage.removeItem(PROFILE_KEY);
  }, [localProfile]);

  useEffect(() => {
    if (clientId) localStorage.setItem(CLIENT_KEY, clientId);
    else localStorage.removeItem(CLIENT_KEY);
  }, [clientId]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  const registerServer = useCallback(
    async (args: { email: string; password: string; name: string; workspace?: { sessions: Session[]; settings: Settings } }) => {
      // Registration only creates the account. The student then signs in with
      // the same email and password, so the session starts from a clean login.
      return backendApi.register(serverUrl, args);
    },
    [serverUrl],
  );

  const loginServer = useCallback(
    async (args: { email: string; password: string }) => {
      const res = await backendApi.login(serverUrl, args);
      if (res.token) setAuthToken(res.token);
      setServerUser(res.user);
      setKeyStatusState(res.keyStatus || {});
      emitHydrate(res);
      return res;
    },
    [serverUrl, emitHydrate],
  );

  const startGoogleServerFlow = useCallback(async () => {
    const returnTo = window.location.href.split("#")[0];
    const { url } = await backendApi.googleUrl(serverUrl, returnTo);
    window.location.href = url;
  }, [serverUrl]);

  const refreshServerUser = useCallback(async () => {
    if (!serverInfo) return null;
    try {
      const me = await backendApi.me(serverUrl);
      setServerUser(me.user);
      setKeyStatusState(me.keyStatus || {});
      emitHydrate(me);
      return me;
    } catch (error) {
      if (isAuthError(error)) {
        setAuthToken("");
        setServerUser(null);
        setNotice("Your session expired. Please sign in again.");
      }
      return null;
    }
  }, [serverInfo, serverUrl, emitHydrate]);

  const setKeyStatus = useCallback((pid: string, st: { masked: string; updatedAt: number } | null) => {
    setKeyStatusState((prev) => {
      const next = { ...prev };
      if (st) next[pid] = st;
      else delete next[pid];
      return next;
    });
  }, []);

  /* ---------------- Browser fallback auth ---------------- */
  const saveClientId = useCallback((id: string) => {
    setClientId(id.trim());
    if (id.trim()) setNotice("Client ID saved.");
  }, []);

  const signInLocal = useCallback((name: string) => {
    setLocalProfile({ kind: "local", name: name.trim() || "Student" });
  }, []);

  const signInGoogle = useCallback(
    async (container: HTMLElement) => {
      const effectiveClientId = (serverInfo?.googleClientId || clientId).trim();
      if (!effectiveClientId) throw new Error("Add your Google OAuth Client ID first.");
      const g = await loadGsi();
      g.accounts.id.initialize({
        client_id: effectiveClientId,
        callback: async (r: GsiCredential) => {
          if (serverInfo) {
            try {
              const res = await backendApi.googleVerifyToken(serverUrl, r.credential);
              if (res.token) setAuthToken(res.token);
              setServerUser(res.user);
              setKeyStatusState(res.keyStatus || {});
              emitHydrate(res);
              setNotice(null);
              return;
            } catch (e: any) {
              setNotice(String(e?.message || e));
              return;
            }
          }
          const claims = decodeJwt(r.credential);
          if (!claims) return setNotice("Google returned an unreadable token.");
          setLocalProfile({
            kind: "google",
            name: claims.name || claims.email || "Student",
            email: claims.email,
            picture: claims.picture,
            sub: claims.sub,
          });
          setNotice(null);
        },
        auto_select: false,
        use_fedcm_for_prompt: true,
      });
      container.innerHTML = "";
      g.accounts.id.renderButton(container, {
        type: "standard",
        theme: "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
        logo_alignment: "left",
        width: 260,
      });
    },
    [clientId, serverInfo, serverUrl, emitHydrate],
  );

  const connectDrive = useCallback(async () => {
    const id = clientId.trim();
    if (!id) throw new Error("Add your Google OAuth Client ID first.");
    if (localProfile?.kind !== "google") throw new Error("Sign in with Google before connecting Drive.");
    const g = await loadGsi();
    return new Promise<boolean>((resolve, reject) => {
      const client = g.accounts.oauth2.initTokenClient({
        client_id: id,
        scope: SCOPE,
        callback: (r: GsiTokenResponse) => {
          if (!r?.access_token) return reject(new Error("Google didn't grant Drive access."));
          setToken({ access: r.access_token, expires: Date.now() + (r.expires_in ?? 3600) * 1000 });
          resolve(true);
        },
        error_callback: (e: any) => reject(new Error(e?.message || "Drive access refused.")),
      });
      client.requestAccessToken({ prompt: "" });
    });
  }, [clientId, localProfile]);

  const driveReady = !!token && token.expires > Date.now() + 5000;

  const ensureToken = useCallback(async () => {
    if (tokenRef.current && tokenRef.current.expires > Date.now() + 5000) return tokenRef.current.access;
    await connectDrive();
    return tokenRef.current!.access;
  }, [connectDrive]);

  const findBackup = useCallback(async (access: string) => {
    const url =
      "https://www.googleapis.com/drive/v3/files?spaces=appDataFolder" +
      `&q=${encodeURIComponent(`name='${BACKUP_NAME}' and trashed=false`)}` +
      "&fields=files(id,name,modifiedTime)&orderBy=modifiedTime%20desc&pageSize=1";
    const res = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });
    if (!res.ok) throw new Error(`Drive list failed (${res.status}).`);
    const j = await res.json();
    return j.files?.[0]?.id ?? null;
  }, []);

  const backup = useCallback(
    async (payload: unknown) => {
      if (localProfile?.kind !== "google") throw new Error("Sign in with Google first.");
      setSyncing(true);
      try {
        const access = await ensureToken();
        const body: Backup = {
          app: "first-principles",
          at: new Date().toISOString(),
          device: navigator.userAgent.includes("Mobile") ? "mobile" : "desktop",
          payload,
        };
        const meta = { name: BACKUP_NAME, parents: ["appDataFolder"] };
        const boundary = "fp" + uid();
        const multipart =
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
          `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(body)}\r\n--${boundary}--`;
        const existing = await findBackup(access);
        const url = existing
          ? `https://www.googleapis.com/upload/drive/v3/files/${existing}?uploadType=multipart`
          : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart";
        const res = await fetch(url, {
          method: existing ? "PATCH" : "POST",
          headers: { Authorization: `Bearer ${access}`, "Content-Type": `multipart/related; boundary=${boundary}` },
          body: multipart,
        });
        if (!res.ok) throw new Error(`Backup failed (${res.status}).`);
        const at = new Date().toLocaleString();
        setLastSync(at);
        localStorage.setItem("fp-lastsync", at);
        setNotice(`Backed up ${new Date().toLocaleTimeString()}`);
      } finally {
        setSyncing(false);
      }
    },
    [localProfile, ensureToken, findBackup],
  );

  const restore = useCallback(async () => {
    if (localProfile?.kind !== "google") throw new Error("Sign in with Google first.");
    setSyncing(true);
    try {
      const access = await ensureToken();
      const id = await findBackup(access);
      if (!id) throw new Error("No backup found in Drive yet.");
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, {
        headers: { Authorization: `Bearer ${access}` },
      });
      if (!res.ok) throw new Error(`Restore failed (${res.status}).`);
      const j = (await res.json()) as Backup;
      if (j?.app !== "first-principles") throw new Error("Not a valid backup.");
      setNotice(`Restored backup from ${new Date(j.at).toLocaleString()}`);
      return j;
    } finally {
      setSyncing(false);
    }
  }, [localProfile, ensureToken, findBackup]);

  const signOut = useCallback(() => {
    if (serverUser && serverInfo) {
      void backendApi.logout(serverUrl).catch(() => {});
    }
    setAuthToken("");
    setServerUser(null);
    setKeyStatusState({});
    setLocalProfile(null);
    setToken(null);
    setNotice(null);
    try {
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      /* ignore */
    }
  }, [serverUser, serverInfo, serverUrl]);

  const profile: Profile | null = serverUser
    ? { kind: "server", name: serverUser.name, email: serverUser.email, picture: serverUser.picture }
    : localProfile;

  const value = useMemo<Auth>(
    () => ({
      serverUrl,
      serverInfo,
      checkingServer,
      serverUser,
      keyStatus,
      fullstackActive: Boolean(serverInfo && serverUser),
      profile,
      clientId,
      connected: Boolean(serverInfo && serverUser) || (localProfile?.kind === "google" && driveReady),
      syncing,
      lastSync,
      notice,
      connectServerUrl,
      registerServer,
      loginServer,
      startGoogleServerFlow,
      refreshServerUser,
      setKeyStatus,
      onHydrateFromServer,
      saveClientId,
      signInLocal,
      signInGoogle,
      connectDrive,
      backup,
      restore,
      signOut,
      clearNotice: () => setNotice(null),
    }),
    [
      serverUrl,
      serverInfo,
      checkingServer,
      serverUser,
      keyStatus,
      profile,
      clientId,
      localProfile,
      driveReady,
      syncing,
      lastSync,
      notice,
      connectServerUrl,
      registerServer,
      loginServer,
      startGoogleServerFlow,
      refreshServerUser,
      setKeyStatus,
      onHydrateFromServer,
      saveClientId,
      signInLocal,
      signInGoogle,
      connectDrive,
      backup,
      restore,
      signOut,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/* ============================================================
   AccountPanel — fullstack auth + standalone Drive fallback
   ============================================================ */
export function AccountPanel({
  onRestore,
  getWorkspaceSnapshot,
}: {
  onRestore: (b: Backup) => void;
  getWorkspaceSnapshot?: () => { sessions: Session[]; settings: Settings };
}) {
  const a = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [localName, setLocalName] = useState("");
  const [urlDraft, setUrlDraft] = useState(a.serverUrl);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [idDraft, setIdDraft] = useState(a.clientId);
  const [btnHost, setBtnHost] = useState<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!btnHost || a.profile) return;
    if (!a.serverInfo?.googleClientId && !a.clientId) return;
    let dead = false;
    (async () => {
      try {
        await a.signInGoogle(btnHost);
      } catch (e: any) {
        if (!dead) {
          const message = document.createElement("p");
          message.style.cssText =
            "font:12px/1.5 var(--font-text);color:var(--ink-3);text-align:center;padding:6px";
          message.textContent = String(e?.message ?? e);
          btnHost.replaceChildren(message);
        }
      }
    })();
    return () => {
      dead = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [btnHost, a.clientId, a.serverInfo, a.profile]);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setErr(null);
    setSuccess(null);
    try {
      await fn();
    } catch (e: any) {
      setErr(String(e?.message ?? e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* Server connection status */}
      <div className="sheet-2 rounded-md p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: a.serverInfo ? "var(--ok)" : "var(--warn)" }}
            />
            <span className="smallcaps text-ink2">
              {a.checkingServer ? "Checking server…" : a.serverInfo ? "Backend connected" : "Standalone browser"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="focus-ring min-h-9 rounded px-2 text-[11px] text-ink3 hover:bg-raise hover:text-ink"
          >
            Advanced settings
          </button>
        </div>

        <p className="mt-1 text-[11px] leading-snug text-ink3">
          {a.serverInfo
            ? `Connected to SQLite backend (${a.serverUrl || "same origin"}). Auth, encrypted keys, PDF parsing and memory run on the server.`
            : "No backend connected. You can continue locally; your studies stay on this device and will not sync to the cloud."}
        </p>

        {showAdvanced && (
          <div className="mt-2.5 space-y-3 border-t border-line pt-2.5">
            <div className="smallcaps text-ink3">Server connection</div>
            <div className="flex gap-1.5">
              <input
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="http://localhost:3001 (leave blank for same origin)"
                spellCheck={false}
                className="min-w-0 flex-1 rounded border border-line bg-paper px-2 py-1.5 font-mono text-[11px] text-ink placeholder:text-ink3 outline-none"
              />
              <button
                onClick={() =>
                  run("probe", async () => {
                    const info = await a.connectServerUrl(urlDraft);
                    if (!info) throw new Error("No Miko backend responded at that URL.");
                  })
                }
                disabled={busy === "probe"}
                className="focus-ring shrink-0 rounded border border-line px-2.5 py-1.5 text-[11.5px] text-ink2 hover:border-linehard hover:text-ink"
              >
                {busy === "probe" ? "…" : "Connect"}
              </button>
            </div>
            <div className="space-y-1.5 border-t border-line pt-2.5">
              <span className="smallcaps text-ink3">Google browser sign-in setup</span>
              <p className="text-[11px] leading-snug text-ink3">
                Only needed for Google sign-in without a backend configured for Google OAuth.
              </p>
              <code className="block break-all rounded border border-line bg-paper px-1.5 py-1 font-mono text-[10.5px] text-accent2">
                {origin}
              </code>
              <div className="flex gap-1.5">
                <input
                  value={idDraft}
                  onChange={(e) => setIdDraft(e.target.value)}
                  placeholder="Google Web OAuth Client ID"
                  spellCheck={false}
                  className="min-w-0 flex-1 rounded border border-line bg-paper px-2 py-1.5 font-mono text-[11px] text-ink placeholder:text-ink3 outline-none"
                />
                <button
                  type="button"
                  onClick={() => a.saveClientId(idDraft)}
                  className="focus-ring shrink-0 rounded border border-line px-2.5 py-1.5 text-[11.5px] text-ink2 hover:border-linehard"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Signed-in state */}
      {a.profile ? (
        <div className="space-y-3">
          <div className="sheet flex items-center gap-3 rounded-md px-3 py-2.5">
            {a.profile.picture ? (
              <img src={a.profile.picture} alt="" className="h-9 w-9 rounded-full border border-line object-cover" />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent/10 text-[13px] text-accent">
                {a.profile.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] text-ink">{a.profile.name}</p>
              <p className="truncate text-[11px] text-ink3">
                {a.profile.kind === "server"
                  ? `${a.profile.email} · synced to SQLite`
                  : a.profile.email ?? "local profile on this device"}
              </p>
            </div>
          </div>

          {a.profile.kind === "server" ? (
            <div className="sheet-2 space-y-2 rounded-md p-2.5">
              <span className="smallcaps text-ink3">Server account</span>
              <p className="text-[11.5px] leading-snug text-ink3">
                Your studies, spaced-repetition memory, practice board, sources, and encrypted API keys sync automatically
                to your account database.
              </p>
              <div className="flex gap-1.5">
                <button
                  onClick={() =>
                    run("sync", async () => {
                      await a.refreshServerUser();
                    })
                  }
                  disabled={busy === "sync"}
                  className="focus-ring flex-1 rounded-md border border-line px-2 py-1.5 text-[11.5px] text-ink2 hover:border-linehard hover:text-ink"
                >
                  {busy === "sync" ? "Syncing…" : "Refresh from server"}
                </button>
                <button
                  onClick={a.signOut}
                  className="focus-ring rounded-md border border-line px-3 py-1.5 text-[11.5px] text-ink3 hover:border-err/40 hover:text-err"
                >
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <div className="sheet-2 rounded-md p-2.5">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="smallcaps text-ink3">Drive backup</span>
                <span className={a.connected ? "text-[10.5px] text-ok" : "text-[10.5px] text-ink3"}>
                  {a.connected ? "connected" : "not connected"}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {a.profile.kind === "google" && !a.connected && (
                  <button
                    onClick={() => run("drive", async () => void (await a.connectDrive()))}
                    className="focus-ring rounded-md border border-line px-2 py-1.5 text-[11.5px] text-ink2 hover:border-linehard"
                  >
                    Connect Drive
                  </button>
                )}
                {a.profile.kind === "google" && (
                  <>
                    <button
                      onClick={() =>
                        run("backup", async () => {
                          const raw = localStorage.getItem("first-principles-v1");
                          const blob = raw ? JSON.parse(raw) : {};
                          await a.backup({ ...blob, keys: {} });
                        })
                      }
                      disabled={!a.connected || busy === "backup"}
                      className="focus-ring rounded-md border border-line px-2 py-1.5 text-[11.5px] text-ink2 hover:border-linehard disabled:opacity-40"
                    >
                      Back up now
                    </button>
                    <button
                      onClick={() =>
                        run("restore", async () => {
                          const b = await a.restore();
                          if (b) onRestore(b);
                        })
                      }
                      disabled={!a.connected || busy === "restore"}
                      className="focus-ring rounded-md border border-line px-2 py-1.5 text-[11.5px] text-ink2 hover:border-linehard disabled:opacity-40"
                    >
                      Restore here
                    </button>
                  </>
                )}
                <button
                  onClick={a.signOut}
                  className="focus-ring rounded-md border border-line px-2 py-1.5 text-[11.5px] text-ink3 hover:border-err/40 hover:text-err"
                >
                  Sign out
                </button>
              </div>
              {a.lastSync && <p className="mt-2 text-[10.5px] text-ink3">Last backup {a.lastSync}</p>}
            </div>
          )}
        </div>
      ) : a.serverInfo ? (
        /* Email accounts and workspace sync require the connected backend. */
        <div className="sheet rounded-md p-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="display text-[15px] text-ink">Miko account</span>
            <span className="text-[10.5px] text-ink3">Email &amp; password</span>
          </div>

          <div className="mt-3 grid grid-cols-2 rounded-md border border-line bg-paper2 p-0.5" role="group" aria-label="Account action">
            {(["register", "login"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={authMode === mode}
                onClick={() => {
                  setAuthMode(mode);
                  setErr(null);
                  setSuccess(null);
                  setPassword("");
                }}
                className={`focus-ring rounded px-2 py-1.5 text-[12px] transition-colors ${
                  authMode === mode ? "bg-paper font-medium text-ink shadow-[var(--shadow-1)]" : "text-ink3 hover:text-ink2"
                }`}
              >
                {mode === "register" ? "Create account" : "Sign in"}
              </button>
            ))}
          </div>

          <p className="mt-2.5 text-[11px] leading-snug text-ink3">
            {authMode === "register"
              ? "Choose an email and password. After creating the account, you'll sign in with the same email."
              : "Sign in with the email and password you used when creating your account."}
          </p>

          <form
            className="settle mt-3 space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run("auth", async () => {
                const normalizedEmail = email.trim().toLowerCase();
                if (authMode === "register") {
                  await a.registerServer({
                    email: normalizedEmail,
                    password,
                    name: name.trim(),
                    workspace: getWorkspaceSnapshot?.(),
                  });
                  setEmail(normalizedEmail);
                  setPassword("");
                  setAuthMode("login");
                  setSuccess("Account created. Sign in with your email and password.");
                } else {
                  await a.loginServer({ email: normalizedEmail, password });
                  setPassword("");
                  setSuccess(null);
                }
              });
            }}
          >
            {authMode === "register" && (
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
                required
                className="w-full rounded-md border border-line bg-paper2 px-2.5 py-2 text-[12.5px] text-ink placeholder:text-ink3 outline-none focus:border-linehard"
              />
            )}
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="w-full rounded-md border border-line bg-paper2 px-2.5 py-2 text-[12.5px] text-ink placeholder:text-ink3 outline-none focus:border-linehard"
            />
            <input
              type="password"
              required
              minLength={authMode === "register" ? 8 : undefined}
              autoComplete={authMode === "register" ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={authMode === "register" ? "Create a password (8+ characters)" : "Password"}
              className="w-full rounded-md border border-line bg-paper2 px-2.5 py-2 text-[12.5px] text-ink placeholder:text-ink3 outline-none focus:border-linehard"
            />
            <button
              type="submit"
              disabled={busy === "auth"}
              className="focus-ring w-full rounded-md bg-ink py-2 text-[12.5px] font-medium text-paper hover:bg-ink2 disabled:opacity-50"
            >
              {busy === "auth" ? "Working…" : authMode === "register" ? "Create account" : "Sign in"}
            </button>
          </form>

          {a.serverInfo.googleOAuth && (
            <>
              <div className="my-3 flex items-center gap-2 text-[10px] uppercase tracking-[0.12em] text-ink3">
                <span className="h-px flex-1 bg-line" />
                or
                <span className="h-px flex-1 bg-line" />
              </div>
              <button
                type="button"
                onClick={() => run("google", () => a.startGoogleServerFlow())}
                disabled={busy === "google"}
                className="focus-ring flex w-full items-center justify-center gap-2 rounded-md border border-line bg-paper2 py-2 text-[12.5px] text-ink hover:border-linehard"
              >
                Continue with Google
              </button>
            </>
          )}

          {authMode === "register" && (
            <p className="mt-2 text-[11px] leading-snug text-ink3">
              Creating an account links this device's current study chats to your email.
            </p>
          )}
        </div>
      ) : (
        /* Standalone browser fallback */
        <div className="space-y-3">
          <div className="sheet rounded-md p-3">
            <span className="smallcaps mb-1 block text-ink3">Email &amp; password account</span>
            <p className="text-[11px] leading-relaxed text-ink3">
              Create an account and sign in with your email. This needs a connected Miko backend — paste its URL here to connect.
            </p>
            <div className="mt-2 flex gap-1.5">
              <input
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="https://your-miko-server.example"
                spellCheck={false}
                className="min-w-0 flex-1 rounded border border-line bg-paper2 px-2 py-1.5 font-mono text-[11px] text-ink placeholder:text-ink3 outline-none focus:border-linehard"
              />
              <button
                type="button"
                onClick={() =>
                  run("probe", async () => {
                    const info = await a.connectServerUrl(urlDraft);
                    if (!info) throw new Error("No Miko backend responded at that URL.");
                  })
                }
                disabled={busy === "probe"}
                className="focus-ring shrink-0 rounded border border-line px-2.5 py-1.5 text-[11.5px] text-ink2 hover:border-linehard hover:text-ink"
              >
                {busy === "probe" ? "…" : "Connect"}
              </button>
            </div>
          </div>
          <div className="sheet-2 rounded-md p-3">
            <span className="smallcaps mb-2 block text-ink3">Google sign-in (optional)</span>
            <div ref={setBtnHost} className="flex min-h-[38px] justify-center" />
            {!a.clientId && (
              <p className="mt-1.5 text-center text-[11px] text-ink3">
                Google sign-in is not configured. You can continue locally below.
              </p>
            )}
          </div>

          <div className="sheet rounded-md p-3">
            <span className="smallcaps mb-1 block text-ink3">Continue locally</span>
            <p className="mb-2 text-[11px] leading-snug text-ink3">
              Your studies stay on this device. Local mode does not provide cloud sync.
            </p>
            <div className="flex gap-1.5">
              <input
                value={localName}
                onChange={(e) => setLocalName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && localName.trim() && a.signInLocal(localName)}
                placeholder="Your name"
                className="min-w-0 flex-1 rounded border border-line bg-paper2 px-2 py-1.5 text-[12.5px] text-ink placeholder:text-ink3 outline-none"
              />
              <button
                type="button"
                onClick={() => localName.trim() && a.signInLocal(localName)}
                className="focus-ring min-h-9 shrink-0 rounded bg-ink px-3 text-[12px] font-medium text-paper hover:bg-ink2"
              >
                Continue locally
              </button>
            </div>
          </div>
        </div>
      )}

      {success && !err && (
        <div className="flex items-start gap-2 rounded-md border border-ok/40 px-2.5 py-2 text-[11.5px] leading-snug text-ok">
          <span className="min-w-0 flex-1">{success}</span>
          <button
            onClick={() => setSuccess(null)}
            aria-label="Dismiss message"
            className="shrink-0 rounded px-1 opacity-70 hover:opacity-100"
          >
            ×
          </button>
        </div>
      )}
      {(err || a.notice) && (
        <div
          className={`flex items-start gap-2 rounded-md border px-2.5 py-2 text-[11.5px] leading-snug ${
            err ? "border-err/40 text-err" : "border-accent2/40 text-accent2"
          }`}
        >
          <span className="min-w-0 flex-1">{err ?? a.notice}</span>
          <button
            onClick={() => {
              setErr(null);
              a.clearNotice();
            }}
            className="shrink-0 rounded px-1 opacity-70 hover:opacity-100"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
