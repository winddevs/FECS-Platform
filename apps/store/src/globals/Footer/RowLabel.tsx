"use client";
import { RowLabelProps, useRowLabel } from "@payloadcms/ui";

import { Header } from "@/payload-types";

export const RowLabel: React.FC<RowLabelProps> = () => {
  const data = useRowLabel<NonNullable<Header["navItems"]>[number]>();

  const label = data?.data?.linkFields?.link?.label
    ? `Nav item ${data.rowNumber !== undefined ? data.rowNumber + 1 : ""}: ${data.data.linkFields.link.label}`
    : "Row";

  return <div>{label}</div>;
};
