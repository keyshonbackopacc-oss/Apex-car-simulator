import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Flag,
  Globe,
  LogOut,
  Plus,
  Send,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { ChatMessage } from '../services/multiplayer';
import {
  addFriendByCode,
  checkUsernameAvailable,
  claimUniqueUsername,
  createOnlineRoom,
  deleteOnlineRoom,
  removeFriendRequest,
  respondFriendRequest,
  validateUsernameFormat,
  type FriendRequestDoc,
  type OnlineRoomDoc,
  type PlayerProfile,
} from '../services/social';

interface SocialModalProps {
  open: boolean;
  onClose: () => void;
  userSignedIn: boolean;
  authLoading: boolean;
  profile: PlayerProfile | null;
  authError: string;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onProfileUpdated: (next: PlayerProfile) => void;
  friendRelations: FriendRequestDoc[];
  publicRooms: OnlineRoomDoc[];
  connectedRoomId: string;
  connectedPlayerCount: number;
  chatMessages: ChatMessage[];
  onJoinRoom: (roomId: string) => void;
  onLeaveRoom: () => void;
  onStartOnlineRace: () => void;
  onSendChat: (text: string) => void;
  onStartOfflineRace: () => void;
}

export const SocialModal: React.FC<SocialModalProps> = ({
  open,
  onClose,
  userSignedIn,
  authLoading,
  profile,
  authError,
  onSignInGoogle,
  onSignOut,
  onProfileUpdated,
  friendRelations,
  publicRooms,
  connectedRoomId,
  connectedPlayerCount,
  chatMessages,
  onJoinRoom,
  onLeaveRoom,
  onStartOnlineRace,
  onSendChat,
  onStartOfflineRace,
}) => {
  const [tab, setTab] = useState<'rooms' | 'friends'>('rooms');
  const [copiedCode, setCopiedCode] = useState(false);
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [friendMsg, setFriendMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [friendBusy, setFriendBusy] = useState(false);

  const [usernameInput, setUsernameInput] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [usernameBusy, setUsernameBusy] = useState(false);

  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomMode, setNewRoomMode] = useState<'freeroam' | 'race'>('freeroam');
  const [newRoomPublic, setNewRoomPublic] = useState(true);
  const [joinRoomInput, setJoinRoomInput] = useState('');
  const [roomError, setRoomError] = useState('');
  const [roomBusy, setRoomBusy] = useState(false);
  const [roomCounts, setRoomCounts] = useState<Record<string, number>>({});
  const [chatInput, setChatInput] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    const fetchCounts = async () => {
      try {
        const res = await fetch('/api/rooms/stats');
        if (!res.ok) return;
        const json = (await res.json()) as { counts?: Record<string, number> };
        if (active && json.counts) setRoomCounts(json.counts);
      } catch {
        // ignore transient network errors
      }
    };
    void fetchCounts();
    const t = window.setInterval(() => {
      void fetchCounts();
    }, 4000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, [open]);

  if (!open) return null;

  const incomingPending = profile
    ? friendRelations.filter((r) => r.toUid === profile.uid && r.status === 'pending')
    : [];
  const outgoingPending = profile
    ? friendRelations.filter((r) => r.fromUid === profile.uid && r.status === 'pending')
    : [];
  const acceptedFriends = profile
    ? friendRelations.filter((r) => r.status === 'accepted')
    : [];

  const handleCopyCode = async () => {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(profile.friendCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !friendCodeInput.trim()) return;
    setFriendBusy(true);
    setFriendMsg(null);
    try {
      const res = await addFriendByCode(profile, friendCodeInput);
      setFriendMsg({ ok: res.ok, text: res.message });
      if (res.ok) setFriendCodeInput('');
    } catch (err) {
      setFriendMsg({ ok: false, text: err instanceof Error ? err.message : 'Failed to send request.' });
    } finally {
      setFriendBusy(false);
    }
  };

  const handleCheckUsername = async () => {
    const v = validateUsernameFormat(usernameInput);
    if (!v.ok) {
      setUsernameStatus({ ok: false, text: v.error || 'Invalid username.' });
      return;
    }
    setUsernameBusy(true);
    setUsernameStatus(null);
    try {
      const res = await checkUsernameAvailable(usernameInput);
      setUsernameStatus({ ok: res.available, text: res.message });
    } catch (err) {
      setUsernameStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not check username.',
      });
    } finally {
      setUsernameBusy(false);
    }
  };

  const handleClaimUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const v = validateUsernameFormat(usernameInput);
    if (!v.ok) {
      setUsernameStatus({ ok: false, text: v.error || 'Invalid username.' });
      return;
    }
    setUsernameBusy(true);
    setUsernameStatus(null);
    try {
      const res = await claimUniqueUsername(profile, usernameInput);
      setUsernameStatus({ ok: res.ok, text: res.message });
      if (res.ok && res.profile) {
        onProfileUpdated(res.profile);
        setUsernameInput('');
      }
    } catch (err) {
      setUsernameStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'Could not claim username.',
      });
    } finally {
      setUsernameBusy(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    if (!profile.username) {
      setRoomError('Choose your unique username above before creating a room.');
      return;
    }
    setRoomBusy(true);
    setRoomError('');
    try {
      const room = await createOnlineRoom(profile, newRoomName, newRoomMode, newRoomPublic);
      setNewRoomName('');
      onJoinRoom(room.roomId);
    } catch (err) {
      setRoomError(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setRoomBusy(false);
    }
  };

  const handleJoinCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (profile && !profile.username) {
      setRoomError('Choose your unique username above before joining a room.');
      return;
    }
    const cleaned = joinRoomInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleaned.length < 3) {
      setRoomError('Enter a valid Room ID (at least 3 characters).');
      return;
    }
    setRoomError('');
    onJoinRoom(cleaned);
    setJoinRoomInput('');
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    onSendChat(text);
    setChatInput('');
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-white/15 bg-slate-950 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 bg-slate-900/90">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-sky-400" />
            <h2 className="font-display text-lg font-bold text-white">Online & Friends</h2>
            {connectedRoomId && (
              <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                Connected · {connectedRoomId} ({connectedPlayerCount})
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {userSignedIn && profile && (
              <button
                type="button"
                onClick={onSignOut}
                className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-200"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Online & Friends"
              className="w-8 h-8 rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {!userSignedIn ? (
            <div className="flex flex-col items-center justify-center py-8 px-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center mb-3">
                <Users className="w-6 h-6 text-sky-400" />
              </div>
              <h3 className="font-display text-xl font-bold text-white mb-1">
                Sign in to race online & add friends
              </h3>
              <p className="text-xs text-slate-400 max-w-md mb-4">
                Sign in with Google to get your personal Friend Code, add friends, and join live multiplayer rooms. You can also test Offline Bot Races right away without signing in.
              </p>
              {authError && (
                <div className="mb-3 rounded-lg border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {authError}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={authLoading}
                  className="rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-5 py-2.5 font-display text-sm font-bold text-slate-950 transition-colors"
                >
                  {authLoading ? 'Signing in...' : 'Sign in with Google'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onStartOfflineRace();
                    onClose();
                  }}
                  className="rounded-xl border border-white/15 bg-slate-800 hover:bg-slate-700 px-5 py-2.5 font-display text-sm font-semibold text-white transition-colors"
                >
                  Play Offline Bot Race
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Profile & Friend Code Bar */}
              {profile && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/90 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400/40 flex items-center justify-center font-display font-bold text-amber-300 text-sm">
                      {profile.displayName.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-white leading-tight">
                        <span>{profile.username ? `@${profile.displayName}` : profile.displayName}</span>
                        {profile.username && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                            <Check className="w-2.5 h-2.5" />
                            Unique
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Wins: <span className="font-mono-num text-amber-400">{profile.wins}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400">Your Friend Code:</span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      className="flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 font-mono-num text-xs font-bold text-amber-300"
                    >
                      {profile.friendCode}
                      {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )}

              {/* Required One-Time Unique Online Username Picker */}
              {profile && !profile.username && (
                <form
                  onSubmit={handleClaimUsername}
                  className="rounded-xl border border-amber-400/50 bg-amber-500/10 p-3 space-y-2"
                >
                  <div>
                    <div className="text-xs font-bold text-amber-300">
                      Choose Your Unique Online Username
                    </div>
                    <p className="text-[11px] text-slate-300">
                      Pick a 3–16 character name (letters, numbers, underscores). Each username can only be used once across all players and is locked to your account.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="text"
                      value={usernameInput}
                      onChange={(e) => {
                        setUsernameInput(e.target.value);
                        setUsernameStatus(null);
                      }}
                      maxLength={16}
                      placeholder="e.g. ApexKing_99"
                      className="flex-1 min-w-[160px] rounded-lg border border-white/20 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      disabled={usernameBusy}
                      onClick={() => void handleCheckUsername()}
                      className="rounded-lg border border-white/20 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap"
                    >
                      Check
                    </button>
                    <button
                      type="submit"
                      disabled={usernameBusy}
                      className="rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-slate-950 whitespace-nowrap"
                    >
                      {usernameBusy ? 'Saving...' : 'Claim Username'}
                    </button>
                  </div>
                  {usernameStatus && (
                    <div
                      className={`text-[11px] font-medium ${
                        usernameStatus.ok ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {usernameStatus.text}
                    </div>
                  )}
                </form>
              )}

              {/* Tabs */}
              <div className="flex items-center gap-1.5 border-b border-white/10 pb-2">
                <button
                  type="button"
                  onClick={() => setTab('rooms')}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    tab === 'rooms' ? 'bg-sky-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Multiplayer Rooms
                </button>
                <button
                  type="button"
                  onClick={() => setTab('friends')}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    tab === 'friends' ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Friends ({acceptedFriends.length})
                  {incomingPending.length > 0 && (
                    <span className="ml-0.5 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">
                      {incomingPending.length}
                    </span>
                  )}
                </button>
              </div>

              {tab === 'rooms' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Left: Active Connection / Chat / Join */}
                  <div className="space-y-3">
                    {connectedRoomId ? (
                      <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/25 p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-xs font-bold text-emerald-300">Room: {connectedRoomId}</div>
                            <div className="text-[11px] text-slate-300">{connectedPlayerCount} player(s) online</div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onStartOnlineRace();
                                onClose();
                              }}
                              className="flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-950"
                            >
                              <Flag className="w-3 h-3" />
                              Start Race
                            </button>
                            <button
                              type="button"
                              onClick={onLeaveRoom}
                              className="rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                            >
                              Leave
                            </button>
                          </div>
                        </div>

                        {/* Room Chat */}
                        <div className="rounded-lg border border-white/10 bg-slate-950/80 p-2">
                          <div className="max-h-24 overflow-y-auto space-y-1 text-[11px] mb-2">
                            {chatMessages.length === 0 ? (
                              <div className="text-slate-500">No chat messages yet.</div>
                            ) : (
                              chatMessages.map((m, i) => (
                                <div key={`${m.ts}_${i}`} className="text-slate-200">
                                  <span className="font-semibold text-sky-400">{m.name}: </span>
                                  <span>{m.text}</span>
                                </div>
                              ))
                            )}
                          </div>
                          <form onSubmit={handleChatSubmit} className="flex gap-1.5">
                            <input
                              type="text"
                              value={chatInput}
                              onChange={(e) => setChatInput(e.target.value)}
                              maxLength={120}
                              placeholder="Say hi to room..."
                              className="flex-1 rounded-md border border-white/15 bg-slate-900 px-2.5 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                            />
                            <button
                              type="submit"
                              aria-label="Send chat"
                              className="rounded-md bg-sky-500 hover:bg-sky-400 px-2.5 py-1 text-slate-950"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-white/10 bg-slate-900/80 p-3 space-y-2.5">
                        <div className="text-xs font-semibold text-white">Quick Join</div>
                        <button
                          type="button"
                          onClick={() => {
                            if (profile && !profile.username) {
                              setRoomError('Choose your unique username above before joining a room.');
                              return;
                            }
                            onJoinRoom('GLOBAL');
                            onClose();
                          }}
                          className="w-full flex items-center justify-between rounded-lg bg-sky-500 hover:bg-sky-400 px-3 py-2 text-xs font-bold text-slate-950 transition-colors"
                        >
                          <span>Global Public Lobby (GLOBAL)</span>
                          <span className="font-mono-num">{roomCounts.GLOBAL || 0} online</span>
                        </button>
                        <form onSubmit={handleJoinCustom} className="flex gap-1.5">
                          <input
                            type="text"
                            value={joinRoomInput}
                            onChange={(e) => setJoinRoomInput(e.target.value.toUpperCase())}
                            maxLength={24}
                            placeholder="Enter Room ID..."
                            className="flex-1 rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                          />
                          <button
                            type="submit"
                            className="rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            Join
                          </button>
                        </form>
                      </div>
                    )}

                    {/* Create Room */}
                    <form onSubmit={handleCreateRoom} className="rounded-xl border border-white/10 bg-slate-900/80 p-3 space-y-2">
                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <Plus className="w-3.5 h-3.5 text-amber-400" />
                        Create Room
                      </div>
                      <input
                        type="text"
                        value={newRoomName}
                        onChange={(e) => setNewRoomName(e.target.value)}
                        maxLength={36}
                        placeholder="Room name (e.g. Sunset Drift)"
                        className="w-full rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                      />
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex rounded-md border border-white/15 overflow-hidden">
                          <button
                            type="button"
                            onClick={() => setNewRoomMode('freeroam')}
                            className={`px-2.5 py-1 font-medium ${newRoomMode === 'freeroam' ? 'bg-amber-500 text-slate-950' : 'bg-slate-950 text-slate-300'}`}
                          >
                            Free Roam
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewRoomMode('race')}
                            className={`px-2.5 py-1 font-medium ${newRoomMode === 'race' ? 'bg-amber-500 text-slate-950' : 'bg-slate-950 text-slate-300'}`}
                          >
                            Race
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setNewRoomPublic((v) => !v)}
                          className={`rounded-md border px-2.5 py-1 font-medium ${
                            newRoomPublic
                              ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-white/15 bg-slate-950 text-slate-300'
                          }`}
                        >
                          {newRoomPublic ? 'Public' : 'Private'}
                        </button>
                      </div>
                      {roomError && <div className="text-[11px] text-rose-400">{roomError}</div>}
                      <button
                        type="submit"
                        disabled={roomBusy}
                        className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 py-1.5 text-xs font-bold text-slate-950"
                      >
                        {roomBusy ? 'Creating...' : 'Create & Join Room'}
                      </button>
                    </form>
                  </div>

                  {/* Right: Public Rooms Directory */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/80 p-3 flex flex-col">
                    <div className="text-xs font-semibold text-white mb-2">Public Rooms</div>
                    <div className="flex-1 max-h-56 overflow-y-auto space-y-1.5">
                      {publicRooms.length === 0 ? (
                        <div className="text-[11px] text-slate-500 py-6 text-center">
                          No custom public rooms yet. Join Global Lobby or create one!
                        </div>
                      ) : (
                        publicRooms.map((r) => (
                          <div
                            key={r.roomId}
                            className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950/90 px-2.5 py-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">{r.name}</div>
                              <div className="text-[10px] text-slate-400">
                                {r.roomId} · {r.mode === 'race' ? 'Race' : 'Free Roam'} · {roomCounts[r.roomId] || 0} online
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (profile && !profile.username) {
                                    setRoomError('Choose your unique username above before joining a room.');
                                    return;
                                  }
                                  onJoinRoom(r.roomId);
                                  onClose();
                                }}
                                className="rounded bg-sky-500 hover:bg-sky-400 px-2.5 py-1 text-[11px] font-bold text-slate-950"
                              >
                                Join
                              </button>
                              {profile && r.hostUid === profile.uid && (
                                <button
                                  type="button"
                                  aria-label="Delete room"
                                  onClick={() => void deleteOnlineRoom(r.roomId)}
                                  className="rounded border border-white/15 bg-slate-800 hover:bg-rose-600 p-1 text-slate-300 hover:text-white"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Left: Add Friend + Pending */}
                  <div className="space-y-3">
                    <form onSubmit={handleAddFriend} className="rounded-xl border border-white/10 bg-slate-900/80 p-3 space-y-2">
                      <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                        <UserPlus className="w-3.5 h-3.5 text-amber-400" />
                        Add Friend by Code
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={friendCodeInput}
                          onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
                          maxLength={10}
                          placeholder="e.g. APX7K2Q"
                          className="flex-1 rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 font-mono-num text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="submit"
                          disabled={friendBusy}
                          className="rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3 py-1.5 text-xs font-bold text-slate-950"
                        >
                          {friendBusy ? '...' : 'Add'}
                        </button>
                      </div>
                      {friendMsg && (
                        <div className={`text-[11px] ${friendMsg.ok ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {friendMsg.text}
                        </div>
                      )}
                    </form>

                    {/* Incoming Friend Requests */}
                    <div className="rounded-xl border border-white/10 bg-slate-900/80 p-3 space-y-2">
                      <div className="text-xs font-semibold text-white">
                        Incoming Requests ({incomingPending.length})
                      </div>
                      {incomingPending.length === 0 ? (
                        <div className="text-[11px] text-slate-500">No pending requests.</div>
                      ) : (
                        <div className="space-y-1.5">
                          {incomingPending.map((req) => (
                            <div
                              key={req.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-white truncate">{req.fromName}</div>
                                <div className="font-mono-num text-[10px] text-slate-400">{req.fromCode}</div>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void respondFriendRequest(req.id, 'accepted')}
                                  className="rounded bg-emerald-500 hover:bg-emerald-400 px-2 py-1 text-[10px] font-bold text-slate-950"
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void respondFriendRequest(req.id, 'declined')}
                                  className="rounded border border-white/15 bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[10px] text-slate-200"
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {outgoingPending.length > 0 && (
                        <div className="pt-2 border-t border-white/10 space-y-1.5">
                          <div className="text-[11px] font-medium text-slate-400">Sent Requests</div>
                          {outgoingPending.map((req) => (
                            <div
                              key={req.id}
                              className="flex items-center justify-between text-[11px] text-slate-300 bg-slate-950/70 rounded-lg px-2.5 py-1"
                            >
                              <span>{req.toName} ({req.toCode})</span>
                              <button
                                type="button"
                                onClick={() => void removeFriendRequest(req.id)}
                                className="text-rose-400 hover:text-rose-300 text-[10px]"
                              >
                                Cancel
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Friends List */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/80 p-3 flex flex-col">
                    <div className="text-xs font-semibold text-white mb-2">
                      Friends ({acceptedFriends.length})
                    </div>
                    <div className="flex-1 max-h-56 overflow-y-auto space-y-1.5">
                      {acceptedFriends.length === 0 ? (
                        <div className="text-[11px] text-slate-500 py-6 text-center">
                          Share your Friend Code ({profile?.friendCode}) or enter a friend&apos;s code to add them!
                        </div>
                      ) : (
                        acceptedFriends.map((f) => {
                          const isSender = profile?.uid === f.fromUid;
                          const name = isSender ? f.toName : f.fromName;
                          const code = isSender ? f.toCode : f.fromCode;
                          return (
                            <div
                              key={f.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950 px-2.5 py-2"
                            >
                              <div>
                                <div className="text-xs font-semibold text-white">{name}</div>
                                <div className="font-mono-num text-[10px] text-amber-400">{code}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => void removeFriendRequest(f.id)}
                                className="rounded border border-white/15 bg-slate-800 hover:bg-rose-600 px-2 py-1 text-[10px] text-slate-300 hover:text-white"
                              >
                                Remove
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
