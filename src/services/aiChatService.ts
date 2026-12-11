
import axios from "axios";

import type {
  ChatRequest,
  ChatResponse,
  ConversationTurn,
} from "../types/chat";

const aiApi = axios.create({
  baseURL:
    import.meta.env.VITE_AI_API_BASE_URL ||
    "http://127.0.0.1:8000",
  timeout: 30000,
  headers: {
    "Content-Type": "application/json",
  },
});

export async function sendChatMessage(
  message: string,
  history: ConversationTurn[] = []
): Promise<ChatResponse> {
  try {
    const payload: ChatRequest = {
      message,
      history: history.slice(-12),
    };

    const response = await aiApi.post<ChatResponse>(
      "/api/chat",
      payload
    );

    if (!response.data.success) {
      throw new Error("AI response was unsuccessful.");
    }

    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      const detail = error.response?.data?.detail;

      throw new Error(
        typeof detail === "string"
          ? detail
          : "Unable to connect to AI assistant."
      );
    }

    throw error;
  }
}
