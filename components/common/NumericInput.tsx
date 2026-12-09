"use client";

import React, { useEffect, useRef, useState } from "react";

export interface NumericInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange" | "min" | "max"
  > {
  value: number;
  onValueChange: (val: number) => void;
  min?: number;
  max?: number;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  /** Value passed to onValueChange when field is cleared (defaults to min ?? 0). */
  emptyFallback?: number;
  /** Display blank string (showing placeholder) when value is 0 and unfocused. */
  blankWhenZero?: boolean;
}

/**
 * Controlled numeric input that preserves an empty string while editing
 * and prevents a stuck leading "0" on iOS/Android/Desktop keyboards.
 */
export default function NumericInput({
  value,
  onValueChange,
  min,
  max,
  allowDecimal = false,
  allowNegative = false,
  emptyFallback,
  blankWhenZero = false,
  onFocus,
  onBlur,
  inputMode,
  className = "",
  ...rest
}: NumericInputProps) {
  const formatDisplay = (num: number): string => {
    if (!Number.isFinite(num)) return "";
    if (blankWhenZero && num === 0) return "";
    return String(num);
  };

  const [text, setText] = useState<string>(() => formatDisplay(value));
  const isFocusedRef = useRef(false);

  useEffect(() => {
    if (!isFocusedRef.current) {
      setText(formatDisplay(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, blankWhenZero]);

  const clampValue = (num: number): number => {
    let next = num;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    return next;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;

    // Keep only digits, optional single decimal point, and optional leading minus
    let cleaned = "";
    let hasDot = false;
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i];
      if (ch >= "0" && ch <= "9") {
        cleaned += ch;
      } else if (allowDecimal && ch === "." && !hasDot) {
        hasDot = true;
        cleaned += ch;
      } else if (allowNegative && ch === "-" && cleaned.length === 0) {
        cleaned += ch;
      }
    }

    // Strip redundant leading zeros before any non-zero digit (e.g. "05000" -> "5000")
    // while leaving "0", "0.5", and backspace-to-"000" intact while typing.
    cleaned = cleaned.replace(/^(-?)0+(?=[1-9])/, "$1");
    if (cleaned.length > text.length) {
      cleaned = cleaned.replace(/^(-?)0{2,}$/, "$10");
    }

    setText(cleaned);

    if (cleaned === "" || cleaned === "-" || cleaned === "." || cleaned === "-.") {
      onValueChange(emptyFallback ?? min ?? 0);
      return;
    }

    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) {
      onValueChange(parsed);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = true;
    onFocus?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    isFocusedRef.current = false;
    const isEmptyOrPartial =
      text === "" || text === "-" || text === "." || text === "-.";
    const rawNum = isEmptyOrPartial
      ? emptyFallback ?? min ?? 0
      : Number(text);
    const finalNum = Number.isFinite(rawNum)
      ? clampValue(rawNum)
      : clampValue(emptyFallback ?? min ?? 0);
    onValueChange(finalNum);
    setText(formatDisplay(finalNum));
    onBlur?.(e);
  };

  const resolvedInputMode =
    inputMode ??
    (allowNegative ? "text" : allowDecimal ? "decimal" : "numeric");

  return (
    <input
      {...rest}
      translate="no"
      className={`notranslate ${className}`.trim()}
      type="text"
      inputMode={resolvedInputMode}
      value={text}
      onChange={handleChange}
      onFocus={handleFocus}
      onBlur={handleBlur}
    />
  );
}
