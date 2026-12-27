
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  throw new Error("GEMINI_API_KEY is missing in .env");
}

const ai = new GoogleGenAI({ apiKey });

export async function askGemini(
  prompt: string
): Promise<string> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: prompt,
    });

    const text = response.text?.trim();

    if (!text) {
      throw new Error("Gemini returned an empty response");
    }

    return text;
  } catch (error: any) {
    const status = error?.status ?? error?.code;

    if (status === 429) {
      throw new Error(
        "Gemini API quota exceeded. Please check your Google AI Studio quota."
      );
    }

    console.error("Gemini API error:", error);
    throw new Error("Gemini API is temporarily unavailable");
  }
}
