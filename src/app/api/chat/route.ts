import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { ARTIST_SYSTEM_PROMPT } from "@/lib/artist-prompt";
import { notifyArtist } from "@/lib/notify";
import { allowRequest, clientKey, TEN_MINUTES } from "@/lib/form-guard";
import { cleanMessages } from "@/lib/chat-guard";

const CHAT_LIMIT_PER_TEN_MINUTES = 30;

const LANGUAGE_NAMES: Record<string, string> = {
  fr: "French", mfe: "Mauritian Creole (Kreol Morisien)", hi: "Hindi",
  zh: "Mandarin Chinese", yue: "Cantonese Chinese", ja: "Japanese", ms: "Malay",
  de: "German", hu: "Hungarian", es: "Spanish", it: "Italian",
  pt: "Portuguese", ar: "Arabic", ko: "Korean",
};

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || "",
});

export async function POST(request: NextRequest) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json(
        { error: "Chat is not configured. Please set OPENAI_API_KEY." },
        { status: 503 }
      );
    }

    if (!allowRequest(`chat:${clientKey(request)}`, CHAT_LIMIT_PER_TEN_MINUTES, TEN_MINUTES)) {
      return NextResponse.json(
        { error: "Too many messages. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const recentMessages = cleanMessages(body?.messages);
    if (!recentMessages) {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }
    const language = typeof body?.language === "string" ? body.language : "en";

    // Notify Erze via SMS on the visitor's first message (fire-and-forget)
    const userMessages = recentMessages.filter((m) => m.role === "user");
    if (userMessages.length === 1) {
      notifyArtist(userMessages[0].content).catch(() => {});
    }

    // Build the system prompt with optional language instruction
    let systemContent = ARTIST_SYSTEM_PROMPT;
    const langName = LANGUAGE_NAMES[language];
    if (langName) {
      systemContent += `\n\n## LANGUAGE INSTRUCTION\nThe visitor prefers ${langName}. Respond ENTIRELY in ${langName}. Keep Julia's voice, and still say you are an AI assistant if asked. Use natural, fluent ${langName} — not machine-translated phrasing.`;
    }

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemContent },
        ...recentMessages,
      ],
      max_tokens: 500,
      temperature: 0.8,
    });

    const reply = completion.choices[0]?.message?.content || "I'm sorry, I seem to be lost in thought. Could you ask me again?";

    return NextResponse.json({ reply });
  } catch (error) {
    console.error("Chat API error:", error);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
