
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { sendChatMessage } from "../../services/aiChatService";
import type {
  ChatMessage,
  ConversationTurn,
} from "../../types/chat";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const getStoreProductUrl = (productId: number): string => {
  return `https://store.zyraluxe.in/product/${productId}`;
};

export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const conversationEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, isLoading]);

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const userMessage = input.trim();

    if (!userMessage || isLoading) {
      return;
    }

    const newUserMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: userMessage,
    };

    setMessages((previous) => [
      ...previous,
      newUserMessage,
    ]);

    setInput("");
    setIsLoading(true);

    try {
      // Prepare previous conversation history.
      const conversationHistory: ConversationTurn[] = messages
        .slice(-12)
        .map((item) => ({
          role: item.role,
          content: item.content,
        }));

      // Send current message with previous conversation history.
      const response = await sendChatMessage(
        userMessage,
        conversationHistory
      );

      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: response.answer,
        products: response.products ?? [],
      };

      setMessages((previous) => [
        ...previous,
        assistantMessage,
      ]);
    } catch (error) {
      console.error("Chat request failed:", error);

      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content:
          "Sorry, I couldn't connect to the AI assistant. Please try again.",
      };

      setMessages((previous) => [
        ...previous,
        errorMessage,
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="ai-chat-widget">
      {isOpen && (
        <section className="ai-chat-window">
          {/* Header */}
          <header className="ai-chat-header">
            <div className="ai-chat-brand">
              <div className="ai-chat-logo">
                <i className="bi bi-stars" />
              </div>

              <div>
                <h5>ZYRALUXE AI</h5>

                <div className="ai-chat-status">
                  <span />
                  Your personal shopping assistant
                </div>
              </div>
            </div>

            <button
              type="button"
              className="ai-chat-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close chat"
            >
              <i className="bi bi-x-lg" />
            </button>
          </header>

          {/* Chat Body */}
          <div className="ai-chat-body">
            <div className="ai-chat-date">
              YOUR SHOPPING ASSISTANT
            </div>

            {/* Welcome Message */}
            <div className="ai-chat-welcome">
              <div className="ai-message-avatar">
                <i className="bi bi-stars" />
              </div>

              <div className="ai-chat-message">
                <div className="ai-message-label">
                  ZYRALUXE AI
                </div>

                <h4>Hello! 👋</h4>

                <p>
                  Welcome to Zyraluxe. I'm here to help
                  you discover products, compare features
                  and find the right choice.
                </p>
              </div>
            </div>

            {/* Conversation */}
            <div className="ai-chat-conversation">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`ai-chat-row ${message.role}`}
                >
                  {/* Assistant Avatar */}
                  {message.role === "assistant" && (
                    <div className="ai-message-avatar">
                      <i className="bi bi-stars" />
                    </div>
                  )}

                  <div className="ai-chat-message-group">
                    {/* Message Bubble */}
                    <div
                      className={`ai-chat-bubble ${message.role}`}
                    >
                      {message.role === "assistant" ? (
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                        >
                          {message.content}
                        </ReactMarkdown>
                      ) : (
                        message.content
                      )}
                    </div>

                    {/* Product Cards */}
                    {message.role === "assistant" &&
                      message.products &&
                      message.products.length > 0 && (
                        <div className="ai-chat-product-list">
                          {message.products.map((product) => {
                            const isVariableProduct =
                              product.product_type === "variable";

                            const availableVariations = (
                              product.variations ?? []
                            ).filter(
                              (variation) =>
                                variation.stock_status === "instock" &&
                                (variation.stock_quantity === null ||
                                  variation.stock_quantity > 0)
                            );

                            const hasBackorderVariations = (
                              product.variations ?? []
                            ).some(
                              (variation) =>
                                variation.stock_status === "onbackorder"
                            );

                            const isSimpleProductInStock =
                              product.stock_status === "instock" &&
                              (product.stock_quantity === null ||
                                product.stock_quantity > 0);

                            const isSimpleProductOnBackorder =
                              product.stock_status === "onbackorder";

                            const stockLabel = isVariableProduct
                              ? availableVariations.length > 0
                                ? "Available Options"
                                : hasBackorderVariations
                                  ? "Available on Backorder"
                                  : "Out of Stock"
                              : isSimpleProductInStock
                                ? product.stock_quantity !== null
                                  ? `In Stock (${product.stock_quantity} available)`
                                  : "In Stock"
                                : isSimpleProductOnBackorder
                                  ? "Available on Backorder"
                                  : "Out of Stock";

                            const isProductAvailable = isVariableProduct
                              ? availableVariations.length > 0 ||
                                hasBackorderVariations
                              : isSimpleProductInStock ||
                                isSimpleProductOnBackorder;

                            const displayPrice =
                              product.display_price ??
                              product.price ??
                              product.price_min;

                            const hasPriceRange =
                              product.price_min !== null &&
                              product.price_max !== null &&
                              product.price_min !== product.price_max;

                            return (
                              <article
                                className="ai-chat-product-card"
                                key={product.woo_product_id}
                              >
                                {/* Product Image */}
                                {product.images?.[0] && (
                                  <img
                                    src={product.images[0]}
                                    alt={product.name}
                                    className="ai-chat-product-image"
                                    loading="lazy"
                                  />
                                )}

                                <div className="ai-chat-product-info">
                                  <h6>{product.name}</h6>

                                  {/* Product Price */}
                                  {displayPrice !== null &&
                                  displayPrice !== undefined ? (
                                    <div className="ai-chat-product-price">
                                      {hasPriceRange
                                        ? `₹${product.price_min!.toLocaleString("en-IN")} – ₹${product.price_max!.toLocaleString("en-IN")}`
                                        : `₹${displayPrice.toLocaleString("en-IN")}`}
                                    </div>
                                  ) : (
                                    <div className="ai-chat-product-price">
                                      Price unavailable
                                    </div>
                                  )}

                                  {/* Stock Status */}
                                  <div
                                    className={`ai-chat-product-stock ${
                                      isProductAvailable
                                        ? "in-stock"
                                        : "out-of-stock"
                                    }`}
                                  >
                                    {stockLabel}
                                  </div>

                                  {/* Product Link */}
                                  {product.woo_product_id && (
                                    <a
                                      href={getStoreProductUrl(product.woo_product_id)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="ai-chat-product-link"
                                    >
                                      View Product
                                      <i className="bi bi-arrow-up-right" />
                                    </a>
                                  )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                  </div>
                </div>
              ))}

              {/* Loading Indicator */}
              {isLoading && (
                <div className="ai-chat-row assistant">
                  <div className="ai-message-avatar">
                    <i className="bi bi-stars" />
                  </div>

                  <div className="ai-chat-bubble assistant ai-typing">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              )}

              <div ref={conversationEndRef} />
            </div>
          </div>

          {/* Chat Footer */}
          <footer className="ai-chat-footer">
            <form
              className="ai-chat-input-wrap"
              onSubmit={handleSubmit}
            >
              <input
                type="text"
                placeholder="Ask me anything..."
                value={input}
                onChange={(event) =>
                  setInput(event.target.value)
                }
                disabled={isLoading}
                aria-label="Chat message"
              />

              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                aria-label="Send message"
              >
                <i className="bi bi-arrow-up" />
              </button>
            </form>

            <div className="ai-chat-powered">
              <i className="bi bi-stars" />
              Powered by Zyraluxe AI
            </div>
          </footer>
        </section>
      )}

      {/* Floating Chat Button */}
      {!isOpen && (
        <button
          type="button"
          className="ai-chat-toggle"
          onClick={() => setIsOpen(true)}
          aria-label="Open AI assistant"
        >
          <i className="bi bi-chat-dots-fill" />
          <span className="ai-chat-toggle-dot" />
        </button>
      )}
    </div>
  );
}
