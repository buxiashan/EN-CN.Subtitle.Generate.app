
import { GoogleGenAI, Type } from "@google/genai";
import { SubtitleSegment } from "../types";

const MODEL_NAME = 'gemini-3-flash-preview';

export const processVideoWithGemini = async (
  base64Data: string,
  mimeType: string,
  onProgressUpdate: (msg: string) => void
): Promise<SubtitleSegment[]> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  onProgressUpdate("Gemini is analyzing video content...");

  const prompt = `
    Please act as a professional video transcriber and translator.
    1. Extract all English dialogue from the provided video.
    2. Transcribe the dialogue exactly as spoken.
    3. Translate the English transcription into fluent, natural Simplified Chinese.
    4. Provide accurate timestamps for each segment in the format HH:MM:SS,mmm.
    5. Ensure no dialogue is skipped and segments are logically divided (typically 3-7 seconds).
    6. Output the result ONLY as a JSON array of objects with keys: id, startTime, endTime, english, chinese.
  `;

  try {
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          parts: [
            { inlineData: { data: base64Data, mimeType: mimeType } },
            { text: prompt }
          ]
        }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.INTEGER },
              startTime: { type: Type.STRING, description: "Format: HH:MM:SS,mmm" },
              endTime: { type: Type.STRING, description: "Format: HH:MM:SS,mmm" },
              english: { type: Type.STRING },
              chinese: { type: Type.STRING }
            },
            required: ["id", "startTime", "endTime", "english", "chinese"]
          }
        }
      }
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("No response content from Gemini.");
    }

    const segments: SubtitleSegment[] = JSON.parse(resultText);
    return segments;
  } catch (error: any) {
    console.error("Gemini processing error:", error);
    throw new Error(`Subtitle Generation Failed: ${error.message || "Unknown error"}`);
  }
};
