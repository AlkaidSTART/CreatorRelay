import {
  Children,
  Fragment,
  forwardRef,
  isValidElement,
  useMemo,
  type ButtonHTMLAttributes,
  type OptionHTMLAttributes,
  type OptgroupHTMLAttributes,
  type ReactNode,
} from "react";
import {
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectRoot,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

export type SelectSize = "sm" | "md";

export interface SelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
  textValue?: string;
}

export interface SelectOptionGroup {
  label: string;
  options: SelectOption[];
  disabled?: boolean;
}

export type SelectEntry = SelectOption | SelectOptionGroup;

export interface SelectChangeEvent {
  target: { value: string; name?: string; id?: string };
  currentTarget: { value: string; name?: string; id?: string };
}

export interface SelectProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "onChange" | "value" | "defaultValue" | "type"
> {
  size?: SelectSize;
  value?: string | number | readonly string[];
  defaultValue?: string | number | readonly string[];
  onChange?: (event: SelectChangeEvent) => void;
  onValueChange?: (value: string) => void;
  options?: SelectEntry[];
  placeholder?: string;
  name?: string;
  required?: boolean;
  leadingIcon?: ReactNode;
  contentClassName?: string;
  align?: "start" | "center" | "end";
  sideOffset?: number;
  children?: ReactNode;
}

// Radix Select reserves "" for the unselected placeholder state; encode empty-string options privately.
export const EMPTY_SELECT_VALUE = "__cr_select_empty__";

export function isSelectOptionGroup(entry: SelectEntry): entry is SelectOptionGroup {
  return "options" in entry;
}

export function extractOptionText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractOptionText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractOptionText(node.props.children);
  }
  return "";
}

export function normalizeSelectValue(
  value: string | number | readonly string[] | undefined,
): string | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) return value[0] !== undefined ? String(value[0]) : "";
  return String(value);
}

export function encodeSelectValue(value: string, hasEmptyOption: boolean): string {
  return value === "" && hasEmptyOption ? EMPTY_SELECT_VALUE : value;
}

export function decodeSelectValue(value: string): string {
  return value === EMPTY_SELECT_VALUE ? "" : value;
}

export function parseSelectChildren(children: ReactNode): SelectEntry[] {
  const entries: SelectEntry[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;

    if (child.type === Fragment) {
      const fragmentProps = child.props as { children?: ReactNode };
      entries.push(...parseSelectChildren(fragmentProps.children));
      return;
    }

    if (child.type === "optgroup") {
      const groupProps = child.props as OptgroupHTMLAttributes<HTMLOptGroupElement>;
      const groupOptions = parseSelectChildren(groupProps.children).filter(
        (entry): entry is SelectOption => !isSelectOptionGroup(entry),
      );
      entries.push({
        label: groupProps.label ?? "",
        disabled: groupProps.disabled,
        options: groupOptions.map((option) => ({
          ...option,
          disabled: option.disabled || groupProps.disabled,
        })),
      });
      return;
    }

    if (child.type === "option") {
      const optionProps = child.props as OptionHTMLAttributes<HTMLOptionElement>;
      const textValue = extractOptionText(optionProps.children);
      const rawValue = optionProps.value;
      const value =
        rawValue === undefined
          ? textValue
          : Array.isArray(rawValue)
            ? String(rawValue[0] ?? "")
            : String(rawValue);
      entries.push({
        value,
        label: optionProps.children,
        disabled: optionProps.disabled,
        textValue,
      });
    }
  });

  return entries;
}

export function hasEmptySelectOption(entries: SelectEntry[]): boolean {
  return entries.some((entry) =>
    isSelectOptionGroup(entry)
      ? entry.options.some((option) => option.value === "")
      : entry.value === "",
  );
}

export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(
  {
    size = "md",
    className = "",
    leadingIcon,
    contentClassName,
    value,
    defaultValue,
    onChange,
    onValueChange,
    options,
    placeholder,
    name,
    id,
    required,
    disabled,
    align = "start",
    sideOffset,
    children,
    ...props
  },
  ref,
) {
  const entries = useMemo(() => options ?? parseSelectChildren(children), [options, children]);
  const hasEmptyOption = useMemo(() => hasEmptySelectOption(entries), [entries]);

  const normalizedValue = normalizeSelectValue(value);
  const normalizedDefaultValue = normalizeSelectValue(defaultValue);

  const rootValue =
    normalizedValue !== undefined ? encodeSelectValue(normalizedValue, hasEmptyOption) : undefined;
  const rootDefaultValue =
    normalizedDefaultValue !== undefined
      ? encodeSelectValue(normalizedDefaultValue, hasEmptyOption)
      : undefined;

  function handleValueChange(nextEncoded: string) {
    const nextValue = decodeSelectValue(nextEncoded);
    onValueChange?.(nextValue);
    if (onChange) {
      const target = { value: nextValue, name, id };
      onChange({ target, currentTarget: target });
    }
  }

  return (
    <SelectRoot
      value={rootValue}
      defaultValue={rootDefaultValue}
      onValueChange={handleValueChange}
      disabled={disabled}
      name={name}
      required={required}
    >
      <SelectTrigger ref={ref} id={id} size={size} className={className} {...props}>
        {leadingIcon}
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent align={align} sideOffset={sideOffset} className={contentClassName}>
        {entries.map((entry, index) =>
          isSelectOptionGroup(entry) ? (
            <SelectGroup key={`group-${entry.label}-${index}`}>
              {entry.label && <SelectLabel>{entry.label}</SelectLabel>}
              {entry.options.map((option) => {
                const encoded = encodeSelectValue(option.value, hasEmptyOption);
                return (
                  <SelectItem
                    key={encoded}
                    value={encoded}
                    disabled={option.disabled}
                    textValue={option.textValue ?? extractOptionText(option.label)}
                  >
                    {option.label}
                  </SelectItem>
                );
              })}
            </SelectGroup>
          ) : (
            <SelectItem
              key={encodeSelectValue(entry.value, hasEmptyOption)}
              value={encodeSelectValue(entry.value, hasEmptyOption)}
              disabled={entry.disabled}
              textValue={entry.textValue ?? extractOptionText(entry.label)}
            >
              {entry.label}
            </SelectItem>
          ),
        )}
      </SelectContent>
    </SelectRoot>
  );
});
