import {
  Bath,
  Droplets,
  Milk,
  Moon,
  Pill,
  Sparkles,
  Thermometer,
} from "lucide-react";
import type { EventType } from "@babycare/types";
import { CATEGORY_TOKENS } from "@/design-system/tokens";

interface CategoryIconProps {
  type: EventType;
  className?: string;
  strokeWidth?: number;
}

export function CategoryIcon({
  type,
  className = "h-5 w-5",
  strokeWidth = 2.1,
}: CategoryIconProps) {
  const icon = CATEGORY_TOKENS[type].icon;
  switch (icon) {
    case "moon":
      return <Moon aria-hidden="true" className={className} strokeWidth={strokeWidth} />;
    case "milk":
      return <Milk aria-hidden="true" className={className} strokeWidth={strokeWidth} />;
    case "droplets":
      return <Droplets aria-hidden="true" className={className} strokeWidth={strokeWidth} />;
    case "bath":
      return <Bath aria-hidden="true" className={className} strokeWidth={strokeWidth} />;
    case "pill":
      return <Pill aria-hidden="true" className={className} strokeWidth={strokeWidth} />;
    case "sparkles":
      return <Sparkles aria-hidden="true" className={className} strokeWidth={strokeWidth} />;
    case "thermometer":
      return <Thermometer aria-hidden="true" className={className} strokeWidth={strokeWidth} />;
  }
}
