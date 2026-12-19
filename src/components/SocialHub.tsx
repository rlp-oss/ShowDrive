import React, { useState } from 'react';
import { SocialPost, SocialProfile, User } from '../types';
import { Users, Heart, MessageSquare, Send, Sparkles, Disc, Mic, Award, Share2, Plus, Calendar, Radio, ThumbsUp } from 'lucide-react';
import { soundEngine } from '../utils/audio/audio';

interface SocialHubProps {
  posts: SocialPost[];
  currentUser: User | null;
  currentUserId: string;
  currentUsername: string;
  onPostMessage: (post: {
    authorId: string;
    authorName: string;
    authorHandle: string;
    authorRole: 'dj_host' | 'karaoke_performer' | 'fan';
    authorAvatarColor: string;
    content: string;
    type: SocialPost['type'];
    songTag?: string;
  }) => void;
  onLikePost: (postId: string) => void;
  onViewSingerProfile?: (singerId: string, singerName: string) => void;
}

const DEFAULT_PROFILES: SocialProfile[] = [];

export const SocialHub: React.FC<SocialHubProps> = ({
  posts,
  currentUser,
  currentUserId,
  currentUsername,
  onPostMessage,
  onLikePost,
  onViewSingerProfile,
}) => {
  const [activeTab, setActiveTab] = useState<'feed' | 'hosts' | 'performers'>('feed');
  const [newContent, setNewContent] = useState('');
  const [postType, setPostType] = useState<SocialPost['type']>('shoutout');
  const [songTag, setSongTag] = useState('');
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});

  const handleToggleFollow = (id: string) => {
    setFollowingMap((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
    soundEngine.play('ding');
  };

  const handleSendPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContent.trim()) return;

    const role: 'dj_host' | 'karaoke_performer' | 'fan' =
      currentUser?.role === 'host' ? 'dj_host' : 'karaoke_performer';

    onPostMessage({
      authorId: currentUserId,
      authorName: currentUsername,
      authorHandle: `@${currentUsername.toLowerCase().replace(/\s+/g, '_')}`,
      authorRole: role,
      authorAvatarColor: role === 'dj_host' ? 'from-fuchsia-600 to-amber-500' : 'from-cyan-500 to-blue-600',
      content: newContent.trim(),
      type: postType,
      songTag: songTag.trim() || undefined,
    });

    setNewContent('');
    setSongTag('');
    soundEngine.play('cheer');
  };

  // Derive real profiles from active posts & signed-in user (zero fake placeholder accounts)
  const derivedProfilesMap = new Map<string, SocialProfile>();
  if (currentUser) {
    derivedProfilesMap.set(currentUser.id, {
      id: currentUser.id,
      name: currentUser.username,
      handle: `@${currentUser.username.toLowerCase().replace(/\s+/g, '_')}`,
      role: currentUser.role === 'host' ? 'dj_host' : 'karaoke_performer',
      bio: currentUser.role === 'host' ? 'Live ShowDrive Host' : 'Live ShowDrive Performer',
      avatarColor: currentUser.role === 'host' ? 'from-fuchsia-600 to-amber-500' : 'from-cyan-500 to-blue-600',
      verified: currentUser.role === 'host',
      location: 'Active Session',
      genres: [],
      followersCount: 0,
      followingCount: 0,
      followers: [],
      badges: [],
    });
  }
  posts.forEach((p) => {
    if (!derivedProfilesMap.has(p.authorId)) {
      derivedProfilesMap.set(p.authorId, {
        id: p.authorId,
        name: p.authorName,
        handle: p.authorHandle,
        role: p.authorRole,
        bio: p.authorRole === 'dj_host' ? 'Live Host' : 'Active Performer',
        avatarColor: p.authorAvatarColor || 'from-cyan-500 to-blue-600',
        verified: p.authorRole === 'dj_host',
        location: 'Live Room',
        genres: [],
        followersCount: 0,
        followingCount: 0,
        followers: [],
        badges: [],
      });
    }
  });
  const allRealProfiles = [...DEFAULT_PROFILES, ...Array.from(derivedProfilesMap.values())];
  const djsAndHosts = allRealProfiles.filter((p) => p.role === 'dj_host');
  const performersAndFans = allRealProfiles.filter((p) => p.role !== 'dj_host');

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* SOCIAL HEADER */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 md:p-6 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-pink-600 via-rose-500 to-amber-500 flex items-center justify-center text-white shadow-lg shadow-pink-500/20">
            <Heart className="w-6 h-6 fill-current animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl md:text-2xl font-black text-white font-display">
                DJs, Hosts &amp; Performers Hub
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-pink-500/20 text-pink-300 border border-pink-500/40 text-[10px] font-bold uppercase tracking-wider">
                Community
              </span>
            </div>
            <p className="text-xs text-neutral-400">
              Connect with DJs, follow top karaoke vocalists, share song hype &amp; cheer live sets
            </p>
          </div>
        </div>

        {/* TABS */}
        <div className="flex items-center gap-1.5 bg-neutral-950 p-1.5 rounded-2xl border border-neutral-800 self-start sm:self-auto">
          <button
            onClick={() => setActiveTab('feed')}
            className={`py-1.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
              activeTab === 'feed'
                ? 'bg-gradient-to-r from-pink-600 to-fuchsia-600 text-white shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" /> Live Wall
          </button>
          <button
            onClick={() => setActiveTab('hosts')}
            className={`py-1.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
              activeTab === 'hosts'
                ? 'bg-gradient-to-r from-pink-600 to-fuchsia-600 text-white shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Disc className="w-3.5 h-3.5" /> DJs &amp; Hosts ({djsAndHosts.length})
          </button>
          <button
            onClick={() => setActiveTab('performers')}
            className={`py-1.5 px-3 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
              activeTab === 'performers'
                ? 'bg-gradient-to-r from-pink-600 to-fuchsia-600 text-white shadow-md'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Mic className="w-3.5 h-3.5" /> Performers ({performersAndFans.length})
          </button>
        </div>
      </div>

      {/* TAB 1: COMMUNITY WALL & POST CREATOR */}
      {activeTab === 'feed' && (
        <div className="space-y-6">
          {/* POST COMPOSER */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-4 sm:p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-pink-400" /> Share a shoutout or hype a performance
              </span>
              <span className="text-[11px] text-neutral-500">Posting as <strong>{currentUsername}</strong></span>
            </div>

            <form onSubmit={handleSendPost} className="space-y-3">
              <textarea
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Shout out a performer, request a DJ genre, or hype your upcoming song..."
                rows={2}
                className="w-full bg-neutral-950 border border-neutral-800 focus:border-pink-500 rounded-2xl p-3 text-xs sm:text-sm text-white placeholder-neutral-500 outline-none transition resize-none"
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    value={postType}
                    onChange={(e) => setPostType(e.target.value as SocialPost['type'])}
                    className="bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-1 text-xs text-neutral-300 font-bold outline-none"
                  >
                    <option value="shoutout">📣 Crowd Shoutout</option>
                    <option value="song_request_hype">🎤 Song Request Hype</option>
                    <option value="performance_clip">⭐ Performance Praise</option>
                    <option value="set_announcement">🎧 DJ Announcement</option>
                  </select>

                  <input
                    type="text"
                    value={songTag}
                    onChange={(e) => setSongTag(e.target.value)}
                    placeholder="Tag a song (optional)..."
                    className="bg-neutral-950 border border-neutral-800 rounded-xl px-2.5 py-1 text-xs text-white placeholder-neutral-500 outline-none w-44"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!newContent.trim()}
                  className="py-1.5 px-4 rounded-xl bg-gradient-to-r from-pink-600 to-fuchsia-600 hover:from-pink-500 hover:to-fuchsia-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-pink-600/20 disabled:opacity-50 cursor-pointer transition"
                >
                  <Send className="w-3.5 h-3.5" /> Post to Wall
                </button>
              </div>
            </form>
          </div>

          {/* POSTS LIST */}
          <div className="space-y-3">
            {posts.map((post) => {
              const isLiked = post.likedBy.includes(currentUserId);

              return (
                <div
                  key={post.id}
                  className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-xl space-y-3 hover:border-neutral-700 transition"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-2xl bg-gradient-to-tr ${post.authorAvatarColor} flex items-center justify-center text-white font-black text-sm shadow-md`}>
                        {post.authorName.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-white">{post.authorName}</span>
                          <span className="text-xs text-neutral-500">{post.authorHandle}</span>
                          <span className={`px-2 py-0.2 rounded-full text-[9px] font-bold uppercase tracking-wider ${
                            post.authorRole === 'dj_host'
                              ? 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/30'
                              : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                          }`}>
                            {post.authorRole === 'dj_host' ? '🎧 DJ / Host' : '🎤 Singer'}
                          </span>
                        </div>
                        <span className="text-[10px] text-neutral-500 font-mono">
                          {new Date(post.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>

                    {post.type && (
                      <span className="px-2.5 py-0.5 rounded-lg bg-neutral-950 border border-neutral-800 text-[10px] font-bold text-neutral-400 capitalize">
                        {post.type.replace('_', ' ')}
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
                    {post.content}
                  </p>

                  {/* Song Tag / Badge Awarded */}
                  {(post.songTag || post.badgeAwarded) && (
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      {post.songTag && (
                        <span className="px-2.5 py-1 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/30 text-fuchsia-300 font-bold flex items-center gap-1">
                          <Mic className="w-3 h-3" /> {post.songTag}
                        </span>
                      )}
                      {post.badgeAwarded && (
                        <span className="px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 font-bold flex items-center gap-1">
                          <Award className="w-3 h-3" /> {post.badgeAwarded}
                        </span>
                      )}
                    </div>
                  )}

                  {/* LIKE & CHEER BUTTONS */}
                  <div className="pt-2 border-t border-neutral-800/80 flex items-center justify-between">
                    <button
                      onClick={() => {
                        onLikePost(post.id);
                        soundEngine.play('cheer');
                      }}
                      className={`flex items-center gap-1.5 py-1 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                        isLiked
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
                      <span>{post.likes}</span>
                    </button>

                    <div className="text-[11px] text-neutral-500">
                      Live crowd reaction • ShowDrive Broadcast
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: DJS & HOSTS DIRECTORY */}
      {activeTab === 'hosts' && (
        djsAndHosts.length === 0 ? (
          <div className="p-8 rounded-2xl bg-neutral-900 border border-neutral-800 text-center text-xs text-neutral-400">
            No hosts have posted or joined the Social Hub yet. Sign in as a Host to appear here.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {djsAndHosts.map((host) => {
            const isFollowing = followingMap[host.id];

            return (
              <div
                key={host.id}
                className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-xl space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${host.avatarColor} flex items-center justify-center text-white shadow-lg`}>
                        <Disc className="w-6 h-6 animate-spin-slow" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-black text-sm text-white">{host.name}</h3>
                          {host.verified && <span className="text-cyan-400 text-xs">✓</span>}
                        </div>
                        <p className="text-xs text-neutral-400">{host.handle}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleFollow(host.id)}
                      className={`py-1.5 px-3.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        isFollowing
                          ? 'bg-neutral-800 text-neutral-300 border border-neutral-700'
                          : 'bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white shadow-md'
                      }`}
                    >
                      {isFollowing ? 'Following ✓' : '+ Follow DJ'}
                    </button>
                  </div>

                  <p className="text-xs text-neutral-300 leading-relaxed">{host.bio}</p>

                  {/* Genres */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {host.genres.map((g, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-lg bg-neutral-950 border border-neutral-800 text-[10px] font-bold text-neutral-400"
                      >
                        {g}
                      </span>
                    ))}
                  </div>

                  {/* Upcoming Sets */}
                  {host.upcomingEvents && host.upcomingEvents.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800/80 space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1">
                        <Calendar className="w-3 h-3" /> Next Live Set
                      </span>
                      <p className="text-xs text-neutral-300 font-bold">{host.upcomingEvents[0]}</p>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-400">
                  <span className="font-mono">
                    <strong className="text-white">{host.followersCount + (isFollowing ? 1 : 0)}</strong> Followers
                  </span>
                  <span className="text-emerald-400 font-bold flex items-center gap-1">
                    <Radio className="w-3 h-3 animate-pulse" /> Live Now
                  </span>
                </div>
              </div>
            );
          })}
        </div>
        )
      )}

      {/* TAB 3: KARAOKE PERFORMERS & FANS DIRECTORY */}
      {activeTab === 'performers' && (
        performersAndFans.length === 0 ? (
          <div className="p-8 rounded-2xl bg-neutral-900 border border-neutral-800 text-center text-xs text-neutral-400">
            No performers have posted in the Social Hub yet. When singers check in or post shoutouts, they appear here.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {performersAndFans.map((singer) => {
            const isFollowing = followingMap[singer.id];

            return (
              <div
                key={singer.id}
                className="bg-neutral-900 border border-neutral-800 rounded-3xl p-5 shadow-xl space-y-4 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${singer.avatarColor} flex items-center justify-center text-white font-black text-sm shadow-lg`}>
                        {singer.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-black text-sm text-white">{singer.name}</h3>
                        </div>
                        <p className="text-xs text-neutral-400">{singer.handle}</p>
                      </div>
                    </div>

                    <button
                      onClick={() => handleToggleFollow(singer.id)}
                      className={`py-1.5 px-3.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        isFollowing
                          ? 'bg-neutral-800 text-neutral-300 border border-neutral-700'
                          : 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md'
                      }`}
                    >
                      {isFollowing ? 'Following ✓' : '+ Follow Singer'}
                    </button>
                  </div>

                  <p className="text-xs text-neutral-300 leading-relaxed">{singer.bio}</p>

                  {/* Badges Earned */}
                  {singer.badges && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {singer.badges.map((b, i) => (
                        <span
                          key={i}
                          className="px-2 py-0.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[10px] font-bold text-amber-300"
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Top Songs */}
                  {singer.topSongs && singer.topSongs.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-neutral-950 border border-neutral-800/80 space-y-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-400 flex items-center gap-1">
                        <Mic className="w-3 h-3" /> Signature Karaoke Songs
                      </span>
                      <p className="text-xs text-neutral-300 font-semibold truncate">
                        {singer.topSongs.join(' • ')}
                      </p>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-neutral-800 flex items-center justify-between text-xs text-neutral-400">
                  <span className="font-mono">
                    <strong className="text-white">{singer.followersCount + (isFollowing ? 1 : 0)}</strong> Followers
                  </span>

                  {onViewSingerProfile && (
                    <button
                      onClick={() => onViewSingerProfile(singer.id, singer.name)}
                      className="text-fuchsia-400 hover:text-fuchsia-300 font-bold hover:underline cursor-pointer"
                    >
                      View Badges &amp; Visits →
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )
      )}
    </div>
  );
};
