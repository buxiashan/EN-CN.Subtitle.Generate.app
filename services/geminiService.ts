
import { GoogleGenAI, Type } from "@google/genai";
import { SubtitleSegment } from "../types";

const MODEL_NAME = 'gemini-3-flash-preview';

export const processVideoWithGemini = async (
  base64Data: string,
  mimeType: string,
  onProgressUpdate: (msg: string) => void
): Promise<SubtitleSegment[]> => {
  // Create a fresh instance for the request
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  onProgressUpdate("Gemini is analyzing video content. This may take a moment...");

  const prompt = `
    Act as a professional video transcriber and translator.
    TASK:
    1. Extract ALL English dialogue from the video.
    2. Transcribe exactly as spoken (Verbatim).
    3. Translate English into natural Simplified Chinese.
    4. Provide timestamps in HH:MM:SS,mmm format.
    5. Ensure timeline continuity and no missing segments.
    
    OUTPUT FORMAT:
    Return ONLY a valid JSON array of objects:
    [{"id": 1, "startTime": "00:00:01,000", "endTime": "00:00:04,500", "english": "Hello world", "chinese": "你好世界"}]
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
        // Thinking budget helps with complex transcription and translation accuracy
        thinkingConfig: { thinkingBudget: 4000 },
        maxOutputTokens: 8192, 
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.INTEGER },
              startTime: { type: Type.STRING },
              endTime: { type: Type.STRING },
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
      throw new Error("The model returned an empty response. The video might be too long or contains no detectable speech.");
    }

    const segments: SubtitleSegment[] = JSON.parse(resultText);
    
    if (!Array.isArray(segments) || segments.length === 0) {
      throw new Error("No dialogue segments were identified in the video.");
    }

    return segments;
  } catch (error: any) {
    console.error("Gemini processing error details:", error);
    
    // Check for specific API error codes
    const errorMessage = error.message || "";
    if (errorMessage.includes("400") || errorMessage.includes("INVALID_ARGUMENT")) {
      throw new Error("Invalid Video Data: The file size might exceed the direct processing limit (20MB for inline data) or the format is unsupported. Please try a smaller clip or a standard MP4 file.");
    } else if (errorMessage.includes("429")) {
      throw new Error("Rate Limit Exceeded: Too many requests. Please wait a moment before trying again.");
    } else if (errorMessage.includes("500")) {
      throw new Error("AI Server Error: Gemini is currently experiencing issues. Please try again later.");
    }
    
    throw new Error(`Subtitle Generation Failed: ${errorMessage}`);
  }
};
