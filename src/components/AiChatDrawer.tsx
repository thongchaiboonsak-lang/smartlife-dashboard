"use client";

import React, { useEffect, useRef, useState } from "react";
import { Bot, Send, X, Sparkles, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import type { Lang } from "@/lib/i18n";

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  text: string;
}

interface AiChatDrawerProps {
  lang: Lang;
  onDevicesChanged: () => void;
}

const QUICK_PROMPTS_TH = [
  "สรุปสถานะบ้านและค่าไฟตอนนี้",
  "เปิดแอร์ห้องนั่งเล่น 24 องศา",
  "เปิดโหมดดูหนังให้หน่อย",
];

const QUICK_PROMPTS_EN = [
  "Summarize home status and power usage",
  "Set living room AC to 24°C",
  "Trigger Movie Time scene",
];

export default function AiChatDrawer({ lang, onDevicesChanged }: AiChatDrawerProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: "welcome",
      role: "assistant",
      text:
        lang === "th"
          ? "สวัสดีครับ! ผมคือผู้ช่วย Smart Life AI (Google Antigravity SDK) พิมพ์สั่งงานอุปกรณ์หรือถามสถานะบ้านได้เลยครับ"
          : "Hello! I'm your Smart Life AI Assistant (Google Antigravity SDK). Ask me about your home or control any device.",
    },
  ]);

  const listRef = useRef<HTMLDivElement | null>(null);
  const msgSeqRef = useRef(1);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open]);

  async function sendMessage(textToSend: string) {
    const clean = textToSend.trim();
    if (!clean || sending) return;

    const userMsg: ChatMsg = { id: `u-${msgSeqRef.current++}`, role: "user", text: clean };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await apiFetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${msgSeqRef.current++}`,
          role: "assistant",
          text: data.reply || data.error || "ไม่สามารถติดต่อ AI Agent ได้",
        },
      ]);
      if (data.ok) {
        onDevicesChanged();
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${msgSeqRef.current++}`,
          role: "assistant",
          text: "เกิดข้อผิดพลาดในการเชื่อมต่อกับเซิร์ฟเวอร์",
        },
      ]);
    } finally {
      setSending(false);
    }
  }

  const prompts = lang === "th" ? QUICK_PROMPTS_TH : QUICK_PROMPTS_EN;

  return (
    <>
      {/* Floating AI Assistant Button */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-40 px-4 py-3 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white font-semibold text-xs shadow-xl shadow-sky-500/25 flex items-center gap-2 hover:scale-105 active:scale-95 transition-transform cursor-pointer"
        >
          <Bot className="w-4 h-4" />
          <span>{lang === "th" ? "สั่งงานด้วย AI" : "AI Assistant"}</span>
        </button>
      )}

      {/* AI Chat Drawer */}
      {open && (
        <div className="toast-enter fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-96 h-[500px] max-h-[80vh] glass-card rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-sky-500/35">
          <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: "var(--border-subtle)" }}>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="text-xs font-bold">Smart Life AI Assistant</div>
                <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                  Powered by Google Antigravity SDK
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg hover:bg-slate-500/15 transition cursor-pointer"
              aria-label="Close AI chat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div ref={listRef} className="flex-1 overflow-y-auto p-3.5 space-y-2.5 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl whitespace-pre-wrap leading-relaxed ${
                    m.role === "user"
                      ? "bg-sky-500 text-white rounded-br-sm"
                      : "border rounded-bl-sm"
                  }`}
                  style={
                    m.role === "assistant"
                      ? {
                          background: "var(--bg-surface-strong)",
                          borderColor: "var(--border-subtle)",
                        }
                      : undefined
                  }
                >
                  {m.text}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div
                  className="px-3.5 py-2 rounded-2xl border flex items-center gap-2 text-[11px]"
                  style={{
                    background: "var(--bg-surface-strong)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                  <span>{lang === "th" ? "กำลังคิดและสั่งงาน..." : "Thinking..."}</span>
                </div>
              </div>
            )}
          </div>

          {/* Quick prompts */}
          <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto">
            {prompts.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendMessage(p)}
                disabled={sending}
                className="shrink-0 px-2.5 py-1 rounded-full border text-[10px] hover:border-sky-400 transition cursor-pointer"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
              >
                {p}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-3 border-t flex items-center gap-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={lang === "th" ? "พิมพ์คำสั่ง เช่น ปิดไฟห้องนั่งเล่น..." : "Type a command..."}
              className="flex-1 px-3 py-2 rounded-xl border text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
              style={{
                background: "var(--bg-surface-strong)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="p-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white disabled:opacity-45 transition cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
