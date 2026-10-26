import React, { useState, useMemo, useRef, useEffect } from 'react';
import type { RawEvidenceItem } from '../types';
import {
  ExternalLink,
  Calendar,
  Phone,
  Video,
  Info,
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowUp,
  Mic,
  Clock,
  Sparkles,
  Smartphone,
  Maximize2,
  Volume2,
  Play,
  Pause,
  ShieldCheck,
  Search,
} from 'lucide-react';

interface MessengerViewProps {
  rawItems: RawEvidenceItem[];
  onSelectExhibit: (
    exhibit: string,
    page: number,
    title: string,
    text: string,
    from: string,
    to: string
  ) => void;
  onShareReceipt?: (payload: {
    exhibit: string;
    page: number;
    title: string;
    text: string;
    from: string;
    to: string;
    timestamp?: string;
  }) => void;
  searchQuery: string;
}

type TapbackType = 'heart' | 'thumbsup' | 'thumbsdown' | 'haha' | 'exclamation' | 'question';

interface InteractiveMessage {
  id: string;
  from: string;
  to: string[];
  text: string;
  timeStr: string;
  exactTimestamp: string;
  exhibit: string;
  page: number;
  isAudio?: boolean;
  audioDuration?: string;
  tapbacks?: { type: TapbackType; sender: string }[];
  isDelivered?: boolean;
}

const HISTORICAL_SESSIONS = [
  { id: 'all', label: 'All Trial Messages', count: '1,582' },
  { id: '5387D', label: 'Normandy Lab Meltdown (TX 5387D)', date: 'Nov 28, 2014' },
  { id: '5387G', label: 'WSJ Expose Response (TX 5387G)', date: 'Oct 17, 2015' },
  { id: '5387A', label: 'Walgreens Arizona Crisis (TX 5387A)', date: 'Sep 23, 2014' },
  { id: '5387E', label: '"We Need to Pray" (TX 5387E)', date: 'Jul 20, 2014' },
  { id: '5387H', label: 'CMS Inspection Panic (TX 5387H)', date: 'Mar 10, 2016' },
];

const SUNNY_REPLIES = [
  "Working on fixing this now. Between Tina and Max we have a mess.",
  "Understood. Will keep dilution protocols strictly confidential.",
  "We built software to remove human error and human judgment.",
  "We will come out of this stronger than ever. They have no idea what we have built.",
  "Already on it. Meeting with the lab leads in 10 minutes.",
  "I am going to hold everyone accountable to our protocol.",
];

export const MessengerView: React.FC<MessengerViewProps> = ({
  rawItems,
  onSelectExhibit,
  onShareReceipt,
  searchQuery,
}) => {
  // Configurable states
  const [channelMode, setChannelMode] = useState<'imessage' | 'sms'>('imessage');
  const [showTimestamps, setShowTimestamps] = useState(false);
  const [viewLayout, setViewLayout] = useState<'iphone' | 'stream'>('iphone');
  const [selectedSessionFilter, setSelectedSessionFilter] = useState<string>('all');
  
  // Interactive composer & messages
  const [inputText, setInputText] = useState('');
  const [activeTapbackId, setActiveTapbackId] = useState<string | null>(null);
  const [userMessages, setUserMessages] = useState<InteractiveMessage[]>([]);
  const [tapbackMap, setTapbackMap] = useState<Record<string, TapbackType>>({
    'msg-2014-11-28T19:12:42Z': 'exclamation',
    'msg-2015-10-17T17:36:05Z': 'heart',
    'msg-2014-09-23T22:42:15Z': 'thumbsdown',
    'msg-2014-07-20T16:15:00Z': 'heart',
    'msg-2016-03-10T17:17:00Z': 'question',
  });

  // Audio voice note simulation
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Filter messages based on chat & session
  const filteredItems = useMemo(() => {
    let items = rawItems.filter((it) => it.channel === 'imessage');

    if (selectedSessionFilter !== 'all') {
      items = items.filter((it) =>
        it.provenance.exhibit.includes(selectedSessionFilter)
      );
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      items = items.filter(
        (it) =>
          (it.quote && it.quote.toLowerCase().includes(q)) ||
          it.title.toLowerCase().includes(q) ||
          it.actors.from.toLowerCase().includes(q) ||
          it.provenance.exhibit.toLowerCase().includes(q)
      );
    }

    return items;
  }, [rawItems, selectedSessionFilter, searchQuery]);

  // Convert rawItems to interactive messages list
  const baseMessages = useMemo<InteractiveMessage[]>(() => {
    return filteredItems.map((item, index) => {
      // Simulate an occasional voice memo for sensory variety
      const isAudio =
        item.quote &&
        (item.quote.toLowerCase().includes('pray') ||
          item.quote.toLowerCase().includes('listen') ||
          item.quote.toLowerCase().includes('call me') ||
          index % 35 === 12);

      const d = new Date(item.timestamp_utc);
      const timeStr = isNaN(d.getTime())
        ? item.display_time
        : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

      return {
        id: `msg-${item.timestamp_utc}-${index}`,
        from: item.actors.from,
        to: item.actors.to,
        text: item.quote || item.title,
        timeStr,
        exactTimestamp: item.display_time,
        exhibit: item.provenance.exhibit,
        page: item.provenance.page,
        isAudio: !!isAudio,
        audioDuration: isAudio ? '0:14' : undefined,
      };
    });
  }, [filteredItems]);

  // Combined messages including live user messages
  const allMessages = useMemo(() => {
    return [...baseMessages, ...userMessages].sort((a, b) =>
      a.id.localeCompare(b.id)
    );
  }, [baseMessages, userMessages]);

  // Group messages into clusters by day and sender
  const messageGroups = useMemo(() => {
    const groups: {
      day: string;
      items: {
        msg: InteractiveMessage;
        isSunny: boolean;
        isFirstInCluster: boolean;
        isLastInCluster: boolean;
      }[];
    }[] = [];

    let currentDay = '';
    let currentDayItems: typeof groups[0]['items'] = [];

    allMessages.forEach((msg, idx) => {
      const msgDay = msg.exactTimestamp ? msg.exactTimestamp.split('•')[0].trim() : 'Admitted Record';
      const isSunny = msg.from.includes('Sunny') || msg.from.includes('Balwani');

      if (msgDay !== currentDay) {
        if (currentDayItems.length > 0) {
          groups.push({ day: currentDay, items: currentDayItems });
        }
        currentDay = msgDay;
        currentDayItems = [];
      }

      // Check clustering with prev & next
      const prevMsg = allMessages[idx - 1];
      const nextMsg = allMessages[idx + 1];

      const prevSame =
        prevMsg &&
        (prevMsg.from.includes('Sunny') === isSunny) &&
        (prevMsg.exactTimestamp?.split('•')[0]?.trim() === msgDay);

      const nextSame =
        nextMsg &&
        (nextMsg.from.includes('Sunny') === isSunny) &&
        (nextMsg.exactTimestamp?.split('•')[0]?.trim() === msgDay);

      currentDayItems.push({
        msg,
        isSunny,
        isFirstInCluster: !prevSame,
        isLastInCluster: !nextSame,
      });
    });

    if (currentDayItems.length > 0) {
      groups.push({ day: currentDay, items: currentDayItems });
    }

    return groups;
  }, [allMessages]);

  // Tapback handling
  const handleToggleTapback = (id: string, type: TapbackType) => {
    setTapbackMap((prev) => {
      const next = { ...prev };
      if (next[id] === type) {
        delete next[id];
      } else {
        next[id] = type;
      }
      return next;
    });
    setActiveTapbackId(null);
  };

  // Live interactive message sending (Elizabeth to Sunny)
  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim()) return;

    const newId = `user-msg-${Date.now()}`;
    const userMsg: InteractiveMessage = {
      id: newId,
      from: 'Elizabeth Holmes',
      to: ['Sunny Balwani'],
      text: inputText.trim(),
      timeStr: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      exactTimestamp: 'Today • Just Now',
      exhibit: 'TX 5387 (Simulated Entry)',
      page: 1,
    };

    setUserMessages((prev) => [...prev, userMsg]);
    setInputText('');

    // Simulate authentic Sunny response after 1.2s delay
    setTimeout(() => {
      const randomReply =
        SUNNY_REPLIES[Math.floor(Math.random() * SUNNY_REPLIES.length)];
      const sunnyMsg: InteractiveMessage = {
        id: `sunny-reply-${Date.now()}`,
        from: 'Sunny Balwani',
        to: ['Elizabeth Holmes'],
        text: randomReply,
        timeStr: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
        exactTimestamp: 'Today • Just Now',
        exhibit: 'TX 5387 (Simulated Entry)',
        page: 1,
      };
      setUserMessages((prev) => [...prev, sunnyMsg]);
    }, 1200);
  };

  const toggleAudio = () => {
    if (isPlayingAudio) {
      setIsPlayingAudio(false);
    } else {
      setIsPlayingAudio(true);
      setAudioProgress(0);
      const interval = setInterval(() => {
        setAudioProgress((prev) => {
          if (prev >= 100) {
            clearInterval(interval);
            setIsPlayingAudio(false);
            return 0;
          }
          return prev + 10;
        });
      }, 250);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [userMessages]);

  const isSms = channelMode === 'sms';

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16 ios-font">
      {/* Top Forensic Control Bar */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 border border-white/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-slate-800 to-slate-700 flex items-center justify-center text-white shadow-md">
            <span className="font-semibold text-sm tracking-wider">SB</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900 tracking-tight">
                Holmes ↔ Balwani Chat
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[10px] mono font-semibold">
                CELLEBRITE EXTRACTION
              </span>
            </div>
            <p className="text-xs text-slate-500 mono">
              Admitted across Trial Exhibits 5387A–5387H in U.S. v. Elizabeth A. Holmes
            </p>
          </div>
        </div>

        {/* View Switchers & Mode Toggles */}
        <div className="flex items-center flex-wrap gap-2 text-xs">
          {/* Export Receipt Button */}
          {onShareReceipt && (
            <button
              onClick={() => {
                const firstGroup = messageGroups[0];
                const firstMsg = firstGroup?.items[0]?.msg;
                if (firstMsg) {
                  onShareReceipt({
                    exhibit: firstMsg.exhibit,
                    page: firstMsg.page,
                    title: `Trial Exhibit ${firstMsg.exhibit}: Holmes-Balwani Messages`,
                    text: firstMsg.text,
                    from: firstMsg.from,
                    to: firstMsg.to.join(', '),
                    timestamp: firstMsg.exactTimestamp || firstMsg.timeStr,
                  });
                }
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black hover:bg-slate-800 text-white font-medium text-xs shadow-xs transition-colors"
              title="Export Current Chat Receipt & Post on X"
            >
              <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 22.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
              <span>Export Receipt</span>
            </button>
          )}

          {/* iMessage vs SMS Mode Toggle */}
          <div className="flex items-center p-0.5 rounded-full bg-slate-200/70 border border-slate-300/60 shadow-inner">
            <button
              onClick={() => setChannelMode('imessage')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full font-medium transition-all ${
                channelMode === 'imessage'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-white shadow-xs"></span>
              <span>iMessage</span>
            </button>
            <button
              onClick={() => setChannelMode('sms')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full font-medium transition-all ${
                channelMode === 'sms'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-white shadow-xs"></span>
              <span>Text Message (SMS)</span>
            </button>
          </div>

          {/* Timestamps reveal toggle */}
          <button
            onClick={() => setShowTimestamps(!showTimestamps)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-all ${
              showTimestamps
                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                : 'glass-card text-slate-600 hover:text-slate-900 border-white/80'
            }`}
            title="Swipe or toggle exact forensic timestamps"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{showTimestamps ? 'Timestamps Visible' : 'Reveal Timestamps'}</span>
          </button>

          {/* iPhone Frame vs Wide Stream View */}
          <div className="flex items-center p-0.5 rounded-full bg-slate-200/70 border border-slate-300/60 shadow-inner">
            <button
              onClick={() => setViewLayout('iphone')}
              className={`p-1.5 rounded-full transition-all ${
                viewLayout === 'iphone'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="iPhone Device Shell"
            >
              <Smartphone className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewLayout('stream')}
              className={`p-1.5 rounded-full transition-all ${
                viewLayout === 'stream'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title="Wide Conversation Stream"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Forensic Session Jump Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs mono">
        <span className="text-slate-400 font-medium whitespace-nowrap pl-1">JUMP TO SESSION:</span>
        {HISTORICAL_SESSIONS.map((sess) => (
          <button
            key={sess.id}
            onClick={() => setSelectedSessionFilter(sess.id)}
            className={`px-3 py-1.5 rounded-full whitespace-nowrap transition-all flex items-center gap-1.5 ${
              selectedSessionFilter === sess.id
                ? 'bg-slate-900 text-white font-semibold shadow-xs'
                : 'glass-card text-slate-600 hover:text-slate-900 hover:bg-white/80 border border-white/70'
            }`}
          >
            <span>{sess.label}</span>
            {sess.count && <span className="text-slate-400 text-[10px]">({sess.count})</span>}
          </button>
        ))}
      </div>

      {/* Interactive Messenger Container */}
      <div className="flex justify-center">
        <div
          className={`w-full transition-all duration-300 ${
            viewLayout === 'iphone'
              ? 'max-w-[440px] rounded-[52px] bg-black p-3.5 shadow-[0_25px_70px_rgba(15,23,42,0.35)] ring-1 ring-slate-800/80 border-4 border-slate-700/60'
              : 'max-w-4xl rounded-3xl glass-panel border border-white/90 shadow-xl overflow-hidden'
          }`}
        >
          {/* Real iOS Messages Screen Container */}
          <div className="bg-[#ffffff] rounded-[42px] overflow-hidden flex flex-col h-[760px] relative select-text">
            {/* iOS Status Bar */}
            <div className="bg-white/90 backdrop-blur-md pt-3 px-7 pb-1 flex items-center justify-between text-xs font-semibold text-slate-900 z-30 select-none">
              <span className="tracking-tight text-[13px]">9:41</span>
              {/* Dynamic Island pill */}
              <div className="w-24 h-5 bg-black rounded-full flex items-center justify-end pr-2 gap-1.5 shadow-sm">
                <div className="w-2.5 h-2.5 rounded-full bg-slate-900 ring-1 ring-slate-800"></div>
                <div className="w-1.5 h-1.5 rounded-full bg-blue-950/80"></div>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="flex gap-0.5 items-end h-3">
                  <div className="w-0.5 h-1 bg-slate-900 rounded-xs"></div>
                  <div className="w-0.5 h-1.5 bg-slate-900 rounded-xs"></div>
                  <div className="w-0.5 h-2 bg-slate-900 rounded-xs"></div>
                  <div className="w-0.5 h-2.5 bg-slate-900 rounded-xs"></div>
                </div>
                <span className="text-[11px] font-bold">5G</span>
                <div className="w-5 h-2.5 border border-slate-900 rounded-xs p-0.5 flex items-center">
                  <div className="h-full w-full bg-slate-900 rounded-2xs"></div>
                </div>
              </div>
            </div>

            {/* iOS Navigation Header Bar */}
            <div className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-slate-200/60 px-4 py-2.5 flex items-center justify-between shadow-2xs select-none">
              {/* Back Button */}
              <button
                onClick={() => setSelectedSessionFilter('all')}
                className="flex items-center gap-0.5 text-blue-600 hover:text-blue-700 transition-colors -ml-1 text-[15px] font-normal"
              >
                <ChevronLeft className="w-5 h-5 -mr-1" />
                <span>Messages</span>
                <span className="ml-1 px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-700 text-[11px] font-semibold">
                  101
                </span>
              </button>

              {/* Contact Profile in Center */}
              <div className="flex flex-col items-center cursor-pointer group">
                <div className="relative">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-slate-400 via-slate-300 to-slate-200 flex items-center justify-center text-slate-700 font-semibold text-sm shadow-xs border border-white">
                    SB
                  </div>
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white"></span>
                </div>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="text-xs font-semibold text-slate-900 tracking-tight">
                    Sunny Balwani
                  </span>
                  <ChevronRight className="w-3 h-3 text-slate-400" />
                </div>
                <span className="text-[10px] text-slate-400 font-medium tracking-tight">
                  {isSms ? 'Text Message • SMS' : 'iMessage'}
                </span>
              </div>

              {/* Action Icons */}
              <div className="flex items-center gap-3 text-blue-600">
                <button className="hover:text-blue-700 transition-colors p-1" title="FaceTime Video">
                  <Video className="w-5 h-5" />
                </button>
                <button className="hover:text-blue-700 transition-colors p-1" title="Voice Call">
                  <Phone className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Forensic Case Watermark Notice */}
            <div className="bg-slate-50 border-b border-slate-200/50 px-4 py-1.5 flex items-center justify-between text-[10px] mono text-slate-500">
              <span className="flex items-center gap-1 font-medium">
                <ShieldCheck className="w-3 h-3 text-emerald-600" />
                Cellebrite Physical Analyzer Extraction
              </span>
              <span className="text-slate-400">PRH_0000076</span>
            </div>

            {/* Messages Scroll Area */}
            <div
              onClick={() => setActiveTapbackId(null)}
              className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-white"
            >
              {messageGroups.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-400 text-xs mono space-y-2">
                  <Search className="w-8 h-8 text-slate-300" />
                  <span>No messages match current filter</span>
                </div>
              ) : (
                messageGroups.map((group, gIdx) => (
                  <div key={gIdx} className="space-y-3">
                    {/* iOS Date Stamp Header */}
                    <div className="flex justify-center my-3 select-none">
                      <span className="text-[11px] font-semibold text-slate-400">
                        {group.day}
                      </span>
                    </div>

                    {/* Messages inside this Day */}
                    <div className="space-y-1">
                      {group.items.map(({ msg, isSunny, isFirstInCluster, isLastInCluster }) => {
                        const hasTapback = tapbackMap[msg.id];
                        const isElizabeth = !isSunny;

                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col relative group transition-transform ${
                              isSunny ? 'items-start' : 'items-end ml-auto'
                            }`}
                          >
                            {/* Tapback Reaction Picker Bar (when clicked) */}
                            {activeTapbackId === msg.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`absolute -top-11 ${
                                  isSunny ? 'left-1' : 'right-1'
                                } z-40 bg-white/95 backdrop-blur-md rounded-full px-2 py-1 shadow-[0_8px_25px_rgba(0,0,0,0.22)] border border-slate-200/90 flex items-center gap-1 animate-spring-pop`}
                              >
                                {[
                                  { type: 'heart', emoji: '❤️' },
                                  { type: 'thumbsup', emoji: '👍' },
                                  { type: 'thumbsdown', emoji: '👎' },
                                  { type: 'haha', emoji: '😂' },
                                  { type: 'exclamation', emoji: '‼️' },
                                  { type: 'question', emoji: '❓' },
                                ].map((r) => (
                                  <button
                                    key={r.type}
                                    onClick={() => handleToggleTapback(msg.id, r.type as any)}
                                    className="w-7 h-7 rounded-full flex items-center justify-center text-sm hover:scale-130 transition-transform hover:bg-slate-100"
                                  >
                                    {r.emoji}
                                  </button>
                                ))}
                              </div>
                            )}

                            {/* Message Bubble Row */}
                            <div
                              className={`flex items-end gap-1.5 max-w-[85%] transition-transform duration-200 ${
                                showTimestamps ? '-translate-x-14' : 'translate-x-0'
                              }`}
                            >
                              {/* The Speech Bubble */}
                              <div
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  setActiveTapbackId(msg.id);
                                }}
                                onClick={() =>
                                  onSelectExhibit(
                                    msg.exhibit,
                                    msg.page,
                                    msg.text.slice(0, 50) + '...',
                                    msg.text,
                                    msg.from,
                                    msg.to.join(', ')
                                  )
                                }
                                className={`relative px-4 py-2 text-[14.5px] leading-[1.38] cursor-pointer transition-all duration-150 select-text ${
                                  isSunny
                                    ? 'bubble-sunny text-slate-900'
                                    : isSms
                                    ? 'bubble-elizabeth-sms text-white'
                                    : 'bubble-elizabeth text-white'
                                } ${
                                  /* Clustering Corner Radius */
                                  isSunny
                                    ? isFirstInCluster && isLastInCluster
                                      ? 'rounded-[18px] rounded-bl-[4px]'
                                      : isFirstInCluster
                                      ? 'rounded-[18px] rounded-bl-[6px]'
                                      : isLastInCluster
                                      ? 'rounded-[18px] rounded-tl-[6px] rounded-bl-[4px]'
                                      : 'rounded-[18px] rounded-l-[6px]'
                                    : isFirstInCluster && isLastInCluster
                                    ? 'rounded-[18px] rounded-br-[4px]'
                                    : isFirstInCluster
                                    ? 'rounded-[18px] rounded-br-[6px]'
                                    : isLastInCluster
                                    ? 'rounded-[18px] rounded-tr-[6px] rounded-br-[4px]'
                                    : 'rounded-[18px] rounded-r-[6px]'
                                } shadow-[0_1px_1.5px_rgba(0,0,0,0.06)]`}
                              >
                                {/* Audio Note Player or Text */}
                                {msg.isAudio ? (
                                  <div
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleAudio();
                                    }}
                                    className="flex items-center gap-3 py-1 pr-1"
                                  >
                                    <button className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center hover:bg-slate-800 transition-colors shadow-xs">
                                      {isPlayingAudio ? (
                                        <Pause className="w-3.5 h-3.5" />
                                      ) : (
                                        <Play className="w-3.5 h-3.5 ml-0.5" />
                                      )}
                                    </button>
                                    <div className="flex items-center gap-0.5 h-5 flex-1 select-none">
                                      {[4, 12, 6, 18, 14, 8, 16, 20, 10, 15, 7, 18, 12, 6, 14].map(
                                        (h, barIdx) => (
                                          <div
                                            key={barIdx}
                                            style={{ height: `${h}px` }}
                                            className={`w-1 rounded-full transition-colors ${
                                              isPlayingAudio && barIdx * 7 <= audioProgress
                                                ? 'bg-blue-600'
                                                : 'bg-slate-400'
                                            }`}
                                          ></div>
                                        )
                                      )}
                                    </div>
                                    <span className="text-xs font-mono text-slate-600">
                                      {msg.audioDuration}
                                    </span>
                                  </div>
                                ) : (
                                  <span>{msg.text}</span>
                                )}

                                {/* Attached Tapback Badge */}
                                {hasTapback && (
                                  <div
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setActiveTapbackId(msg.id);
                                    }}
                                    className={`absolute -top-3 ${
                                      isSunny ? 'right-2' : 'left-2'
                                    } z-20 flex items-center justify-center bg-white shadow-[0_2px_7px_rgba(0,0,0,0.18)] border border-slate-100/90 rounded-full px-1.5 py-0.5 select-none hover:scale-115 transition-transform animate-spring-pop`}
                                  >
                                    <span className="text-[12px] leading-none">
                                      {hasTapback === 'heart' && '❤️'}
                                      {hasTapback === 'thumbsup' && '👍'}
                                      {hasTapback === 'thumbsdown' && '👎'}
                                      {hasTapback === 'haha' && '😂'}
                                      {hasTapback === 'exclamation' && '‼️'}
                                      {hasTapback === 'question' && '❓'}
                                    </span>
                                  </div>
                                )}

                                {/* Pixel-Perfect Apple Speech Bubble Tail (Only on the last bubble in a cluster) */}
                                {isLastInCluster && (
                                  <>
                                    {isSunny ? (
                                      /* Incoming Left Tail */
                                      <svg
                                        className="absolute -bottom-[0.5px] -left-[6.5px] w-[14px] h-[17px] pointer-events-none fill-[#e9e9eb]"
                                        viewBox="0 0 14 17"
                                      >
                                        <path d="M14 0 C14 8 10 14 0 16 C7 16 13 14 14 17 Z" />
                                      </svg>
                                    ) : (
                                      /* Outgoing Right Tail */
                                      <svg
                                        className={`absolute -bottom-[0.5px] -right-[6.5px] w-[14px] h-[17px] pointer-events-none ${
                                          isSms ? 'fill-[#34c759]' : 'fill-[#007aff]'
                                        }`}
                                        viewBox="0 0 14 17"
                                      >
                                        <path d="M0 0 C0 8 4 14 14 16 C7 16 1 14 0 17 Z" />
                                      </svg>
                                    )}
                                  </>
                                )}
                              </div>

                              {/* Hover Action Group: Export Receipt to X & Open Exhibit Link */}
                              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                {onShareReceipt && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onShareReceipt({
                                        exhibit: msg.exhibit,
                                        page: msg.page,
                                        title: `Trial Exhibit ${msg.exhibit}: iMessage Extraction`,
                                        text: msg.text,
                                        from: msg.from,
                                        to: msg.to.join(', '),
                                        timestamp: msg.exactTimestamp || msg.timeStr,
                                      });
                                    }}
                                    className="p-1 rounded-full text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                                    title={`Export Receipt for ${msg.exhibit} / Post on X`}
                                  >
                                    <svg className="w-3 h-3 fill-current" viewBox="0 0 24 24">
                                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 22.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                                    </svg>
                                  </button>
                                )}

                                <button
                                  onClick={() =>
                                    onSelectExhibit(
                                      msg.exhibit,
                                      msg.page,
                                      msg.text.slice(0, 40),
                                      msg.text,
                                      msg.from,
                                      msg.to.join(', ')
                                    )
                                  }
                                  className="p-1 rounded-full text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                                  title={`Open ${msg.exhibit} p.${msg.page} in Inspector`}
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Slide-out Timestamp on Right Margin */}
                            <span
                              className={`absolute right-0 top-1 text-[11px] mono text-slate-400 whitespace-nowrap transition-opacity duration-200 select-none ${
                                showTimestamps ? 'opacity-100' : 'opacity-0 pointer-events-none'
                              }`}
                            >
                              {msg.timeStr}
                            </span>

                            {/* Delivered Status underneath Outgoing Message */}
                            {isElizabeth && isLastInCluster && (
                              <div className="text-[10px] text-slate-400 font-normal pr-1 pt-0.5 select-none">
                                Delivered
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* iOS Bottom Interactive Message Input Bar */}
            <div className="bg-[#f6f6f6] border-t border-slate-200/70 p-2.5 px-3 flex items-center gap-2 select-none">
              <button
                type="button"
                className="w-8 h-8 rounded-full bg-slate-300 text-slate-600 flex items-center justify-center hover:bg-slate-400 transition-colors"
                title="Add Attachment"
              >
                <Plus className="w-5 h-5" />
              </button>

              <form onSubmit={handleSendMessage} className="flex-1 flex items-center relative">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    isSms ? 'Text Message (SMS)' : 'iMessage (Elizabeth Holmes)'
                  }
                  className="w-full bg-white border border-slate-300 rounded-full py-1.5 pl-3.5 pr-9 text-xs sm:text-[13px] text-slate-900 focus:outline-none focus:border-blue-500 shadow-inner"
                />

                <button
                  type="submit"
                  disabled={!inputText.trim()}
                  className={`absolute right-1.5 w-6 h-6 rounded-full flex items-center justify-center transition-all ${
                    inputText.trim()
                      ? isSms
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-200 text-slate-400'
                  }`}
                >
                  <ArrowUp className="w-3.5 h-3.5 stroke-[2.5]" />
                </button>
              </form>

              <button
                type="button"
                onClick={toggleAudio}
                className={`p-1.5 rounded-full transition-colors ${
                  isPlayingAudio
                    ? 'text-blue-600 bg-blue-50 animate-pulse'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Voice Memo Simulation"
              >
                <Mic className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
