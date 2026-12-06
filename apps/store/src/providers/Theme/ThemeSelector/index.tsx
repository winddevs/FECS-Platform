"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ecommerce/ui/components/select";
import { useTranslations } from "next-intl";
import React, { useState } from "react";

import { useTheme } from "..";
import { themeLocalStorageKey } from "./types";

export const ThemeSelector: React.FC = () => {
  const { setTheme } = useTheme();
  const t = useTranslations("components.theme");
  const [value, setValue] = useState("");

  const onThemeChange = (nextValue: string | null) => {
    if (nextValue === "light" || nextValue === "dark") {
      setTheme(nextValue);
      setValue(nextValue);
      return;
    }

    setTheme(null);
    setValue("auto");
  };

  React.useEffect(() => {
    const preference = window.localStorage.getItem(themeLocalStorageKey);
    setValue(preference ?? "auto");
  }, []);

  const options = [
    { value: "auto", label: t("auto") },
    { value: "light", label: t("light") },
    { value: "dark", label: t("dark") },
  ];
  return (
    <Select items={options} onValueChange={onThemeChange} value={value}>
      <SelectTrigger
        aria-label={t("label")}
        className="w-full min-h-11 bg-transparent gap-2 p-0 border-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2"
      >
        <SelectValue placeholder={t("placeholder")} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} side="bottom" sideOffset={4}>
        {options.map(({ value: optionValue, label }) => (
          <SelectItem key={optionValue} value={optionValue}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
