"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    turnstile: {
      render: (container: string | HTMLElement, options: { sitekey: string; theme?: "auto" | "light" | "dark"; callback?: (token: string) => void; "expired-callback"?: () => void; "error-callback"?: () => void; appearance?: "always" | "execute"; "retry-interval"?: number; "retry"?: "auto" | "never" }) => string;
      remove: (widgetId: string) => void;
      reset: (widgetId: string) => void;
      getResponse: (widgetId: string) => string;
      execute: (sitekey: string, options?: { action?: string; cData?: string }) => Promise<string>;
    };
  }
}

interface TurnstileWidgetProps {
  siteKey: string;
  onToken: (token: string) => void;
  theme?: "auto" | "light" | "dark";
  action?: string;
  className?: string;
}

export function TurnstileWidget({ siteKey, onToken, theme = "auto", action, className = "" }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || !window.turnstile) return;
    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      theme,
      callback: onToken,
      "expired-callback": () => onToken(""),
      "error-callback": () => onToken(""),
    });
    return () => {
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
      }
    };
  }, [siteKey, theme, onToken]);

  return <div ref={containerRef} className={className} />;
}

interface TurnstileInvisibleProps {
  siteKey: string;
  onExecute: (token: string) => void;
  action?: string;
}

export function TurnstileInvisible({ siteKey, onExecute, action }: TurnstileInvisibleProps) {
  const executeTurnstile = async () => {
    if (!window.turnstile) return;
    try {
      const token = await window.turnstile.execute(siteKey, { action });
      onExecute(token);
    } catch {
      onExecute("");
    }
  };

  useEffect(() => {
    executeTurnstile();
  }, [siteKey, action]);

  return null;
}