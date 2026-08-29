/**
 * Shared design-system components. Import from "@/components/ui".
 * See frontend/DESIGN.md for prop signatures and usage.
 */
export { Button } from "./Button";
export type { ButtonProps, ButtonVariant, ButtonSize } from "./Button";

export {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardBody,
  CardFooter,
} from "./Card";
export type { CardProps } from "./Card";

export { Badge } from "./Badge";
export type { BadgeProps, BadgeVariant, BadgeSize } from "./Badge";

export { Money } from "./Money";
export type { MoneyProps } from "./Money";

export { Avatar } from "./Avatar";
export type { AvatarProps, AvatarSize } from "./Avatar";

export { StakeMeter } from "./StakeMeter";
export type { StakeMeterProps } from "./StakeMeter";

export { EmptyState } from "./EmptyState";
export type { EmptyStateProps } from "./EmptyState";

export { Skeleton, SkeletonText } from "./Skeleton";
export type { SkeletonProps, SkeletonTextProps } from "./Skeleton";

export {
  Field,
  Input,
  Textarea,
  Select,
} from "./Field";
export type {
  FieldProps,
  InputProps,
  TextareaProps,
  SelectProps,
  ControlSize,
} from "./Field";

export * as Icons from "./icons";
