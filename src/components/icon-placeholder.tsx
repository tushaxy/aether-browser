import * as LucideIcons from "lucide-react";
import type { ComponentType } from "react";

export interface IconPlaceholderProps extends Record<string, unknown> {
  lucide?: string;
  className?: string;
  strokeWidth?: number;
}

export function IconPlaceholder({ lucide, ...props }: IconPlaceholderProps) {
  const Icon = (lucide ? (LucideIcons as unknown as Record<string, ComponentType<Record<string, unknown>>>)[lucide] : null) ?? LucideIcons.Circle;
  return <Icon {...props} />;
}
